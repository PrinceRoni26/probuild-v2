import "server-only";
import ExcelJS from "exceljs";

export type WorkbookCell = string;
export type WorkbookSheetPreview = { name: string; rows: WorkbookCell[][]; truncated: boolean };
export type DetectedTotal = { amount: number; label: string };

const MAX_PREVIEW_ROWS = 300;
const MAX_PREVIEW_COLS = 20;

type CellValue = ExcelJS.CellValue;

/** Numeric value of a cell: plain numbers, formula results, or numeric text like "4,810,978.50". */
function cellNumber(value: CellValue): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (value && typeof value === "object" && "result" in value) {
    const result = (value as { result?: unknown }).result;
    return typeof result === "number" && Number.isFinite(result) ? result : null;
  }
  if (typeof value === "string") {
    const cleaned = value.replace(/[₱,\s]/g, "");
    return /^-?\d+(\.\d+)?$/.test(cleaned) ? Number(cleaned) : null;
  }
  return null;
}

function cellText(cell: ExcelJS.Cell): string {
  try {
    return (cell.text ?? "").toString().trim();
  } catch {
    return "";
  }
}

export async function loadWorkbook(bytes: Buffer) {
  const workbook = new ExcelJS.Workbook();
  // exceljs types expect an older Buffer type; the runtime accepts any Node Buffer.
  await workbook.xlsx.load(bytes as unknown as ArrayBuffer);
  return workbook;
}

/** Rows as display text, for the in-browser preview. */
export function buildPreview(workbook: ExcelJS.Workbook): WorkbookSheetPreview[] {
  return workbook.worksheets.map((sheet) => {
    const rows: WorkbookCell[][] = [];
    const lastRow = Math.min(sheet.rowCount, MAX_PREVIEW_ROWS);
    const lastCol = Math.min(sheet.columnCount, MAX_PREVIEW_COLS);
    for (let r = 1; r <= lastRow; r += 1) {
      const row = sheet.getRow(r);
      const cells: WorkbookCell[] = [];
      for (let c = 1; c <= lastCol; c += 1) cells.push(cellText(row.getCell(c)));
      rows.push(cells);
    }
    // Drop trailing empty rows.
    while (rows.length && rows[rows.length - 1].every((cell) => cell === "")) rows.pop();
    return { name: sheet.name, rows, truncated: sheet.rowCount > MAX_PREVIEW_ROWS || sheet.columnCount > MAX_PREVIEW_COLS };
  });
}

/**
 * Finds the workbook's total. Prefers a "Grand Total" row, then "Total … cost/amount",
 * then a plain "Total" row (sub-totals ignored). The value is the rightmost positive
 * number in that row. Among equal matches, the last one on the sheet wins.
 */
export function detectTotal(workbook: ExcelJS.Workbook): DetectedTotal | null {
  let best: (DetectedTotal & { rank: number }) | null = null;
  for (const sheet of workbook.worksheets) {
    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      const texts: string[] = [];
      let amount: number | null = null;
      row.eachCell({ includeEmpty: false }, (cell) => {
        const number = cellNumber(cell.value);
        if (number !== null) {
          if (number > 0) amount = number;
        } else {
          const text = cellText(cell);
          if (text) texts.push(text);
        }
      });
      const label = texts.join(" ").replace(/[.…]{3,}/g, " ").replace(/\s+/g, " ").trim();
      const lower = label.toLowerCase();
      if (amount === null || !/\btotal\b/.test(lower) || /sub\s*-?\s*total/.test(lower)) return;
      const rank = /grand\s*total/.test(lower) ? 3 : /total.*(cost|amount)/.test(lower) ? 2 : 1;
      if (!best || rank >= best.rank) {
        best = { rank, amount: Math.round(amount * 100) / 100, label: `${label.slice(0, 80)} (${sheet.name}, row ${rowNumber})` };
      }
    });
  }
  if (!best) return null;
  const { amount, label } = best;
  return { amount, label };
}
