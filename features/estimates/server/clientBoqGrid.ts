import "server-only";
import ExcelJS from "exceljs";
import type { Grid, GridCell, GridMerge } from "@/features/estimates/utils/clientBoq/types";

const MAX_ROWS = 3000;
const MAX_COLS = 30;

/** Text Excel shows for a cell; exceljs throws on some merged cells, so fall back gracefully. */
function shownText(cell: ExcelJS.Cell): string {
  try {
    return cell.text ?? "";
  } catch {
    return "";
  }
}

function numberOf(cell: ExcelJS.Cell): number | null {
  const value = cell.value as unknown;
  if (typeof value === "number") return value;
  if (value && typeof value === "object" && "result" in value) {
    const result = (value as { result?: unknown }).result;
    return typeof result === "number" ? result : null;
  }
  return null;
}

function parseMerge(range: string): GridMerge | null {
  const match = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(range);
  if (!match) return null;
  const col = (letters: string) => [...letters].reduce((total, ch) => total * 26 + ch.charCodeAt(0) - 64, 0);
  return { top: Number(match[2]), left: col(match[1]), bottom: Number(match[4]), right: col(match[3]) };
}

export async function loadWorkbook(bytes: ArrayBuffer | Buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(bytes as ArrayBuffer);
  return workbook;
}

/**
 * Reads one sheet (the named one, else the first) into a plain grid: displayed text, number,
 * bold, and whether it is a formula. Hidden parts of merged cells are null.
 */
export async function readGrid(bytes: ArrayBuffer | Buffer, sheetName?: string): Promise<{ sheets: string[]; grid: Grid }> {
  const workbook = await loadWorkbook(bytes);
  const sheets = workbook.worksheets.filter((sheet) => sheet.state === "visible").map((sheet) => sheet.name);
  const sheet = (sheetName && workbook.getWorksheet(sheetName)) || workbook.worksheets.find((ws) => ws.state === "visible");
  if (!sheet) throw new Error("This workbook has no sheets.");

  const merges = Object.keys((sheet as unknown as { _merges: Record<string, unknown> })._merges ?? {})
    .map((key) => parseMerge(String(((sheet as unknown as { _merges: Record<string, { range?: string }> })._merges[key])?.range ?? key)))
    .filter((merge): merge is GridMerge => merge !== null);
  const hidden = new Set<string>();
  for (const merge of merges) {
    for (let r = merge.top; r <= merge.bottom; r++) {
      for (let c = merge.left; c <= merge.right; c++) if (r !== merge.top || c !== merge.left) hidden.add(`${r}:${c}`);
    }
  }

  const rows: (GridCell | null)[][] = [];
  let lastRow = 0;
  let lastCol = 0;
  const rowCount = Math.min(sheet.rowCount, MAX_ROWS);
  for (let r = 1; r <= rowCount; r++) {
    const excelRow = sheet.getRow(r);
    const cells: (GridCell | null)[] = [];
    for (let c = 1; c <= MAX_COLS; c++) {
      const cell = excelRow.getCell(c);
      const text = hidden.has(`${r}:${c}`) ? "" : shownText(cell).replace(/\s+/g, " ").trim();
      if (!text) {
        cells.push(null);
        continue;
      }
      cells.push({ text, num: numberOf(cell), bold: Boolean(cell.font?.bold), formula: Boolean(cell.formula || (cell as unknown as { sharedFormula?: string }).sharedFormula) });
      lastRow = r;
      lastCol = Math.max(lastCol, c);
    }
    rows.push(cells);
  }
  const trimmed = rows.slice(0, lastRow).map((cells) => cells.slice(0, lastCol));
  const colWidths = Array.from({ length: lastCol }, (_, i) => sheet.getColumn(i + 1).width ?? 9);
  return {
    sheets,
    grid: {
      sheet: sheet.name, rows: trimmed, colWidths,
      merges: merges.filter((merge) => merge.top <= lastRow && merge.left <= lastCol),
    },
  };
}
