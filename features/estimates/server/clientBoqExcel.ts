import "server-only";
import type ExcelJS from "exceljs";
import { loadWorkbook } from "@/features/estimates/server/clientBoqGrid";
import type { ClientLayout, ExportData } from "@/features/estimates/utils/clientBoq/types";

const MAX_COLS = 30;
const letter = (col: number): string => (col > 26 ? letter(Math.floor((col - 1) / 26)) : "") + String.fromCharCode(65 + ((col - 1) % 26));
const clone = <T>(value: T): T => (value === undefined ? value : JSON.parse(JSON.stringify(value)));

type Span = { left: number; right: number; rows: number; top: number };
type RowSnap = { height?: number; styles: Map<number, Partial<ExcelJS.Style>>; values: Map<number, ExcelJS.CellValue>; spans: Span[] };

function mergesOf(sheet: ExcelJS.Worksheet): { top: number; left: number; bottom: number; right: number }[] {
  const merges = (sheet as unknown as { _merges: Record<string, { model?: { top: number; left: number; bottom: number; right: number } }> })._merges ?? {};
  return Object.values(merges).map((merge) => merge.model).filter((model): model is NonNullable<typeof model> => Boolean(model));
}

/** The look (and optionally the values) of one row, with the merges that start in it. */
function snapshot(sheet: ExcelJS.Worksheet, rowNumber: number, withValues: boolean, merges: ReturnType<typeof mergesOf>): RowSnap {
  const row = sheet.getRow(rowNumber);
  const styles = new Map<number, Partial<ExcelJS.Style>>();
  const values = new Map<number, ExcelJS.CellValue>();
  for (let col = 1; col <= MAX_COLS; col++) {
    const cell = row.getCell(col);
    if (cell.style && Object.keys(cell.style).length) styles.set(col, clone(cell.style));
    if (withValues && cell.master.address === cell.address && cell.value !== null && cell.value !== undefined) {
      const value = cell.value as { formula?: string; result?: ExcelJS.CellValue };
      // Formulas in the kept rows would point at rows that moved: keep what they showed.
      values.set(col, typeof value === "object" && value && "formula" in value ? (value.result ?? null) : cell.value);
    }
  }
  const spans = merges.filter((m) => m.top === rowNumber).map((m) => ({ left: m.left, right: m.right, rows: m.bottom - m.top, top: m.top }));
  return { height: row.height, styles, values, spans };
}

function paint(sheet: ExcelJS.Worksheet, rowNumber: number, snap: RowSnap) {
  const row = sheet.getRow(rowNumber);
  if (snap.height) row.height = snap.height;
  for (const [col, style] of snap.styles) row.getCell(col).style = clone(style);
  for (const span of snap.spans) {
    try { sheet.mergeCells(rowNumber, span.left, rowNumber + span.rows, span.right); } catch { /* overlapping merge: leave unmerged */ }
  }
  for (const [col, value] of snap.values) row.getCell(col).value = value;
}

/**
 * Probuild's BOQ in the client's own workbook (D-150). Rows above the table header (title,
 * subject, notes, logo) stay as they are. The client's table and summary are replaced by our BOQ
 * items (in the look of their priced rows), each item's lines (in the look of their unpriced rows)
 * and our totals (in the look of their grand total). Their signature rows follow.
 * Returns the workbook and where our table ends, for the PDF.
 */
export async function buildClientWorkbook(bytes: Buffer, layout: ClientLayout, data: ExportData) {
  const workbook = await loadWorkbook(bytes);
  const sheet = workbook.getWorksheet(layout.sheet) ?? workbook.worksheets[0];
  const { columns } = layout;
  const merges = mergesOf(sheet);

  // The project's details and the estimator's name go in before anything is copied.
  for (const detail of layout.details ?? []) sheet.getRow(detail.row).getCell(detail.col).value = `${detail.label}: ${detail.value}`;
  if (layout.preparedBy && data.preparedBy?.name) {
    const { row, col, titleRow } = layout.preparedBy;
    const nameCell = sheet.getRow(row).getCell(col);
    const before = String(nameCell.value ?? "");
    // Keep the sheet's style of writing names (KHURT CHRISTINE P. LIM).
    nameCell.value = before && before === before.toUpperCase() ? data.preparedBy.name.toUpperCase() : data.preparedBy.name;
    if (titleRow && data.preparedBy.title) sheet.getRow(titleRow).getCell(col).value = data.preparedBy.title;
  }

  const itemLook = snapshot(sheet, layout.itemRow, false, merges);
  const lineLook = snapshot(sheet, layout.lineRow, false, merges);
  const totalRow = layout.summaryEnd ?? layout.itemRow;
  const totalLook = snapshot(sheet, totalRow, false, merges);
  const plainTotalLook = layout.summaryStart !== null && layout.summaryStart !== totalRow
    ? snapshot(sheet, Math.max(layout.summaryStart, (layout.summaryEnd ?? layout.summaryStart) - 1), false, merges)
    : totalLook;
  const totalIsFormula = columns.total !== null && Boolean(sheet.getRow(layout.itemRow).getCell(columns.total).formula);
  // Their grand total's label sits in the first text cell of that row (Aklatan: C, merged to G).
  let labelCol = columns.description;
  if (layout.summaryEnd !== null) {
    const row = sheet.getRow(layout.summaryEnd);
    for (let col = 1; col <= MAX_COLS; col++) {
      const cell = row.getCell(col);
      if (cell.master.address === cell.address && typeof cell.value === "string" && cell.value.trim()) { labelCol = col; break; }
    }
  }
  const valueCol = columns.total ?? columns.cost;
  const footer: RowSnap[] = [];
  if (layout.footerStart !== null && layout.footerEnd !== null) {
    for (let row = layout.footerStart; row <= layout.footerEnd; row++) footer.push(snapshot(sheet, row, true, merges));
  }
  const gapBeforeSummary = layout.summaryStart !== null ? Math.max(1, layout.summaryStart - layout.tableEnd - 1) : 1;
  const gapBeforeFooter = layout.footerStart !== null ? Math.max(1, layout.footerStart - (layout.summaryEnd ?? layout.tableEnd) - 1) : 0;

  // Clear everything under the header.
  for (const merge of merges) if (merge.top > layout.headerRow) sheet.unMergeCells(merge.top, merge.left, merge.bottom, merge.right);
  const last = sheet.rowCount;
  for (let rowNumber = layout.headerRow + 1; rowNumber <= last; rowNumber++) {
    const row = sheet.getRow(rowNumber);
    row.eachCell({ includeEmpty: true }, (cell) => { cell.value = null; cell.style = {}; });
    (row as unknown as { height?: number }).height = undefined;
  }

  let r = layout.headerRow + 1;
  const set = (col: number | null, value: ExcelJS.CellValue) => { if (col) sheet.getRow(r).getCell(col).value = value; };
  for (const item of data.items) {
    paint(sheet, r, itemLook);
    set(columns.itemNo, item.itemNo);
    set(columns.description, item.scope);
    set(columns.quantity, item.quantity);
    set(columns.unit, item.unit);
    set(columns.cost, item.unitCents === null ? null : item.unitCents / 100);
    set(columns.total, totalIsFormula
      ? { formula: `${letter(columns.quantity)}${r}*${letter(columns.cost)}${r}`, result: item.amountCents / 100 }
      : item.amountCents / 100);
    r++;
    for (const line of item.lines) {
      paint(sheet, r, lineLook);
      set(columns.itemNo, line.itemNo);
      set(columns.description, line.description);
      set(columns.quantity, line.quantity);
      set(columns.unit, line.unit);
      r++;
    }
  }
  const tableEnd = r - 1;

  r += gapBeforeSummary;
  for (const total of data.totals) {
    paint(sheet, r, total.strong ? totalLook : plainTotalLook);
    set(labelCol, total.label);
    set(valueCol, total.cents / 100);
    r++;
  }

  r += gapBeforeFooter - 1;
  for (const snap of footer) {
    r++;
    paint(sheet, r, snap);
  }

  // The print area pointed at the old rows.
  const area = sheet.pageSetup.printArea;
  if (area) {
    const match = /^(\$?[A-Z]+\$?\d+):(\$?[A-Z]+)\$?\d+$/.exec(area);
    sheet.pageSetup.printArea = match ? `${match[1]}:${match[2]}${Math.max(r, tableEnd)}` : undefined;
  }
  workbook.calcProperties.fullCalcOnLoad = true;
  return { buffer: Buffer.from(await workbook.xlsx.writeBuffer()), tableEnd };
}
