import { runFormula } from "@/lib/formula";

/**
 * The material notepad's calculator (D-141): each line is either a note or a calculation.
 * - `area = 834.2` names a value; later lines can use `area`.
 * - `tiles = area / (0.6 x 0.6) * 1.05` or a bare `834.2 / 0.36 * 105%` shows its answer.
 * - Anything else is a plain note. `//` starts a comment. `1,039.26`, `60x60` and `5%` are understood.
 * Names may contain spaces on the left of `=` ("floor area = 834.2"); use them with _ (floor_area).
 */
export type NoteLine = { value: number | null; name: string | null };

const ASSIGN = /^\s*([A-Za-z_][A-Za-z0-9_ ]{0,40}?)\s*=\s*(.+)$/;

function prepare(expression: string) {
  return expression
    .replace(/=\s*$/, "") // "834.2 / 0.36 =" still works
    .replace(/(\d),(?=\d{3}(?!\d))/g, "$1") // 1,039.26 → 1039.26
    .replace(/(\d+(?:\.\d+)?)\s*%/g, "($1/100)") // 5% → (5/100)
    .replace(/(\d|\))\s*[xX×]\s*(?=[\d(.])/g, "$1*") // 60x60, 0.6 × 0.6
    .trim();
}

const isPlainNumber = (text: string) => /^\s*-?[\d,]*\.?\d+\s*$/.test(text);

export function evaluateNotepad(text: string): NoteLine[] {
  const values: Record<string, number> = {};
  return text.split("\n").map((raw): NoteLine => {
    const line = raw.replace(/\/\/.*$/, "").trim();
    if (!line) return { value: null, name: null };
    const assign = ASSIGN.exec(line);
    if (assign) {
      const name = assign[1].trim().toLowerCase().replace(/\s+/g, "_");
      const result = runFormula(prepare(assign[2]), values);
      if (!result.ok) return { value: null, name: null };
      values[name] = result.value;
      // "area = 834.2" just names a number: no answer to show.
      return { value: isPlainNumber(assign[2]) ? null : result.value, name };
    }
    if (isPlainNumber(line)) return { value: null, name: null };
    const result = runFormula(prepare(line), values);
    return { value: result.ok ? result.value : null, name: null };
  });
}

/** 2,433.08 · 292 · 0.36 */
export function formatNoteValue(value: number) {
  const rounded = Math.round(value * 100) / 100;
  return rounded.toLocaleString("en-PH", { maximumFractionDigits: 2 });
}
