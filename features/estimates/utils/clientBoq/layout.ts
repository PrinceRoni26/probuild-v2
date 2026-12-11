import { cellAt, textAt } from "./detect";
import type { ClientLayout, ColumnMap, Grid, SheetDetail } from "./types";

/** Quantity of a cell, or null when it is not a positive number. */
export function quantityOf(grid: Grid, row: number, col: number): number | null {
  const cell = cellAt(grid, row, col);
  if (!cell || !cell.text.trim()) return null;
  const value = cell.num ?? Number(cell.text.replace(/,/g, "").trim());
  return Number.isFinite(value) && value > 0 ? value : null;
}

const hasContent = (grid: Grid, row: number) => (grid.rows[row - 1] ?? []).some((cell) => cell !== null);
const hasPrice = (grid: Grid, row: number, columns: ColumnMap) =>
  [columns.cost, columns.total].some((col) => col !== null && (cellAt(grid, row, col)?.num ?? 0) > 0);

/** First row after `afterRow` that says "grand total" (else "total"). */
export function findGrandTotalRow(grid: Grid, afterRow: number): number | null {
  let total: number | null = null;
  for (let row = afterRow + 1; row <= grid.rows.length; row++) {
    const texts = (grid.rows[row - 1] ?? []).map((cell) => cell?.text.trim().toLowerCase() ?? "");
    if (texts.some((text) => /grand\s*total/.test(text))) return row;
    if (total === null && texts.some((text) => /^total\b/.test(text))) total = row;
  }
  return total;
}

/**
 * Finds the parts of the client's sheet (D-150): their BOQ table (rows with a description and a
 * quantity), a priced row and an unpriced row to copy the look from, their summary under the
 * table (down to the grand total), and the signature rows after it.
 */
export function analyzeLayout(grid: Grid, headerRow: number, columns: ColumnMap): ClientLayout | null {
  const tableRows: number[] = [];
  for (let row = headerRow + 1; row <= grid.rows.length; row++) {
    if (textAt(grid, row, columns.description) && quantityOf(grid, row, columns.quantity) !== null) tableRows.push(row);
  }
  if (!tableRows.length) return null;
  const tableEnd = tableRows[tableRows.length - 1];
  const itemRow = tableRows.find((row) => hasPrice(grid, row, columns)) ?? tableRows[0];
  const lineRow = tableRows.find((row) => row > itemRow && !hasPrice(grid, row, columns)) ?? itemRow;

  let summaryStart: number | null = null;
  for (let row = tableEnd + 1; row <= grid.rows.length; row++) if (hasContent(grid, row)) { summaryStart = row; break; }
  let summaryEnd: number | null = null;
  if (summaryStart !== null) {
    const grand = findGrandTotalRow(grid, tableEnd);
    if (grand !== null) summaryEnd = grand;
    else {
      // No grand total: the summary is the block of rows right under the table that holds amounts.
      let row = summaryStart;
      while (row <= grid.rows.length && hasContent(grid, row) && (grid.rows[row - 1] ?? []).some((cell) => cell?.num !== null && cell !== null)) row++;
      summaryEnd = row > summaryStart ? row - 1 : null;
      if (summaryEnd === null) summaryStart = null;
    }
  }

  const after = summaryEnd ?? tableEnd;
  let footerStart: number | null = null;
  let footerEnd: number | null = null;
  for (let row = after + 1; row <= grid.rows.length; row++) {
    if (!hasContent(grid, row)) continue;
    footerStart ??= row;
    footerEnd = row;
  }
  return {
    sheet: grid.sheet, headerRow, columns, tableEnd, itemRow, lineRow, summaryStart, summaryEnd, footerStart, footerEnd,
    details: findDetails(grid, headerRow),
    preparedBy: footerStart !== null ? findPreparedBy(grid, footerStart, footerEnd ?? footerStart) : null,
  };
}

/** "Subject: …", "Location: …" lines above the table: a short label, a colon, then a value. */
export function findDetails(grid: Grid, headerRow: number): SheetDetail[] {
  const details: SheetDetail[] = [];
  for (let row = 1; row < headerRow; row++) {
    (grid.rows[row - 1] ?? []).forEach((cell, i) => {
      const match = cell ? /^([A-Za-z][A-Za-z .\/&()-]{1,30}):\s*(\S.*)$/.exec(cell.text) : null;
      if (match) details.push({ row, col: i + 1, label: match[1].trim(), value: match[2].trim() });
    });
  }
  return details.slice(0, 12);
}

/** The name under "Prepared by:" (same column, next rows with text), and the title under the name. */
export function findPreparedBy(grid: Grid, from: number, to: number): ClientLayout["preparedBy"] {
  for (let row = from; row <= to; row++) {
    const col = (grid.rows[row - 1] ?? []).findIndex((cell) => cell !== null && /^prepared\s*by\b/i.test(cell.text)) + 1;
    if (!col) continue;
    const below: number[] = [];
    for (let next = row + 1; next <= to && below.length < 2; next++) if (textAt(grid, next, col)) below.push(next);
    return below.length ? { row: below[0], col, titleRow: below[1] ?? null } : null;
  }
  return null;
}

export type DetailProject = {
  name: string;
  location: string | null;
  client: string | null;
  startDate?: string | null;
  endDate?: string | null;
};

/** Days from start to end, both counted (2026-01-01 to 2026-01-31 = 31). */
function dayCount(start: string, end: string) {
  const days = Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
  return Number.isFinite(days) && days > 0 ? days : null;
}

/**
 * Values to print for the sheet's details (D-150), from the project the estimate belongs to:
 * Subject / Project → project name, Location → location, Owner / Client → client, Project
 * completion / Duration → days between the project's start and end dates. A detail the project
 * does not have is left empty for the estimator to type; the client's own value is never reused.
 */
export function suggestDetails(details: SheetDetail[], project: DetailProject): SheetDetail[] {
  return details.map((detail) => {
    const label = detail.label.toLowerCase();
    const days = project.startDate && project.endDate ? dayCount(project.startDate, project.endDate) : null;
    let value = "";
    if (/subject|project|title|name of work|scope/.test(label) && !/completion|duration|period/.test(label)) value = project.name;
    if (/location|address|site/.test(label)) value = project.location ?? "";
    if (/owner|client|customer/.test(label)) value = project.client ?? "";
    if (/completion|duration|period|days/.test(label)) value = days ? `${days} calendar days` : "";
    if (/^date$/.test(label)) value = new Date().toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" });
    return { ...detail, value };
  });
}
