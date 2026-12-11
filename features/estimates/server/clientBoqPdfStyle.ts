import "server-only";
import type ExcelJS from "exceljs";

/** An RGB colour with 0–1 parts, as pdf-lib wants it. */
export type Rgb = [number, number, number];

const hex = (value: string): Rgb => {
  const v = value.replace(/^#/, "").slice(-6);
  return [parseInt(v.slice(0, 2), 16) / 255, parseInt(v.slice(2, 4), 16) / 255, parseInt(v.slice(4, 6), 16) / 255];
};

// Excel's built-in indexed colours used in practice (the rest fall back to black).
const INDEXED: Record<number, string> = {
  0: "000000", 1: "FFFFFF", 2: "FF0000", 3: "00FF00", 4: "0000FF", 5: "FFFF00", 6: "FF00FF", 7: "00FFFF",
  8: "000000", 9: "FFFFFF", 10: "FF0000", 11: "00FF00", 12: "0000FF", 13: "FFFF00", 22: "C0C0C0", 23: "808080",
};

/**
 * The workbook's theme colours in Excel's index order (0 = light 1, 1 = dark 1, 2 = light 2,
 * 3 = dark 2, 4–9 = accents 1–6), read from its theme; Office defaults when it has none.
 */
export function themeColors(workbook: ExcelJS.Workbook): string[] {
  const xml = Object.values((workbook as unknown as { _themes?: Record<string, string> })._themes ?? {})[0] ?? "";
  const pick = (name: string, fallback: string) => {
    const block = new RegExp(`<a:${name}>([\\s\\S]*?)</a:${name}>`).exec(xml)?.[1] ?? "";
    return /srgbClr val="([0-9A-Fa-f]{6})"/.exec(block)?.[1] ?? /lastClr="([0-9A-Fa-f]{6})"/.exec(block)?.[1] ?? fallback;
  };
  return [
    pick("lt1", "FFFFFF"), pick("dk1", "000000"), pick("lt2", "E7E6E6"), pick("dk2", "44546A"),
    pick("accent1", "4472C4"), pick("accent2", "ED7D31"), pick("accent3", "A5A5A5"),
    pick("accent4", "FFC000"), pick("accent5", "5B9BD5"), pick("accent6", "70AD47"),
  ];
}

/** Excel's tint: lighten (> 0) or darken (< 0) in HLS space. */
function applyTint([r, g, b]: Rgb, tint: number): Rgb {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  let l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h /= 6;
  }
  l = tint < 0 ? l * (1 + tint) : l * (1 - tint) + tint;
  if (s === 0) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t: number) => {
    const x = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return [channel(h + 1 / 3), channel(h), channel(h - 1 / 3)];
}

/** An Excel colour (argb, theme + tint, or indexed) as RGB; null when it means "automatic". */
export function colorOf(color: Partial<ExcelJS.Color> & { indexed?: number; tint?: number } | undefined, theme: string[]): Rgb | null {
  if (!color) return null;
  let base: Rgb | null = null;
  if (color.argb) base = hex(color.argb);
  else if (typeof color.theme === "number" && theme[color.theme]) base = hex(theme[color.theme]);
  else if (typeof color.indexed === "number" && INDEXED[color.indexed]) base = hex(INDEXED[color.indexed]);
  if (!base) return null;
  return color.tint ? applyTint(base, color.tint) : base;
}

/** A cell's background, when it has a solid fill. */
export function fillOf(cell: ExcelJS.Cell, theme: string[]): Rgb | null {
  const fill = cell.fill as ExcelJS.FillPattern | undefined;
  if (!fill || fill.type !== "pattern" || fill.pattern !== "solid") return null;
  return colorOf(fill.fgColor, theme);
}

/** How a number is shown: an accounting currency sign kept apart (left), and the number text. */
export type Shown = { sign: string | null; text: string };

/**
 * Formats a number the way the cell's number format shows it, for the formats BOQ sheets use:
 * General, 0 / 0.00, #,##0.00, percentages, and accounting formats with a currency sign
 * (₱ 150,000.00, "-" for zero).
 */
export function formatNumber(value: number, numFmt: string | undefined): Shown {
  const format = numFmt && numFmt !== "General" ? numFmt : "";
  if (!format) {
    const text = Number.isInteger(value) ? String(value) : String(Math.round(value * 1e9) / 1e9);
    return { sign: null, text };
  }
  const sections = format.split(";");
  const section = (value < 0 && sections[1]) || (value === 0 && sections[2]) || sections[0];
  const sign = /"([^"0#?,.]+)"\s*\*/.exec(section)?.[1] ?? /\[\$([^\]-]+)/.exec(section)?.[1]?.trim() ?? null;
  if (value === 0 && sections[2] && /"-"/.test(sections[2])) return { sign, text: "-" };
  const percent = section.includes("%");
  const decimals = /\.(0+)/.exec(section)?.[1].length ?? 0;
  const grouped = /#,##0|0,0/.test(section);
  const shown = Math.abs(percent ? value * 100 : value).toLocaleString("en-US", {
    minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: grouped,
  });
  let text = shown;
  if (value < 0) {
    // Without a negative section Excel adds "-"; with one, it shows what that section says.
    const literal = section.replace(/"[^"]*"/g, "");
    text = !sections[1] ? `-${shown}` : literal.includes("(") ? `(${shown})` : literal.includes("-") ? `-${shown}` : shown;
  }
  return { sign, text: `${text}${percent ? "%" : ""}` };
}

/** What a cell shows as text (numbers formatted, formulas by their result, rich text joined). */
export function shownValue(cell: ExcelJS.Cell): Shown | null {
  let value = cell.value as unknown;
  if (value && typeof value === "object" && "result" in value) value = (value as { result?: unknown }).result;
  if (value && typeof value === "object" && "richText" in value) value = (value as { richText: { text: string }[] }).richText.map((run) => run.text).join("");
  if (value && typeof value === "object" && "text" in value) value = (value as { text: unknown }).text;
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return formatNumber(value, cell.numFmt);
  if (value instanceof Date) return { sign: null, text: value.toLocaleDateString("en-PH") };
  if (typeof value === "boolean") return { sign: null, text: value ? "TRUE" : "FALSE" };
  if (typeof value === "object") return null;
  return { sign: null, text: String(value) };
}
