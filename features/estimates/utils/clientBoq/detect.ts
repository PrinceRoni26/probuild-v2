import type { ColumnMap, Grid, GridCell } from "./types";

export const cellAt = (grid: Grid, row: number, col: number): GridCell | null => grid.rows[row - 1]?.[col - 1] ?? null;
export const textAt = (grid: Grid, row: number, col: number) => cellAt(grid, row, col)?.text.trim() ?? "";
const norm = (text: string) => text.toLowerCase().replace(/\s+/g, " ").replace(/[.:#]/g, "").trim();

type Role = keyof ColumnMap;
const MATCHERS: [Role, RegExp][] = [
  ["total", /^(total|amount|total amount|total cost|total price)\b/],
  ["cost", /^(unit cost|unit price|cost|price|rate|unit rate|labor cost|cost per unit)$/],
  ["quantity", /^(qty|qnty|quantity|quantities)$/],
  ["unit", /^(unit|units|uom|u\/m)$/],
  ["description", /(desc|scope|particular|item of work|work item|items of work)/],
  ["itemNo", /^(item|item no|no|nos|item number|ref)$/],
];

/** Roles found in one row's texts, keyed by column. */
function rolesInRow(grid: Grid, row: number) {
  const found: Partial<ColumnMap> = {};
  const width = grid.rows[row - 1]?.length ?? 0;
  for (let col = 1; col <= width; col++) {
    const text = norm(textAt(grid, row, col));
    if (!text) continue;
    const role = MATCHERS.find(([, pattern]) => pattern.test(text))?.[0];
    if (role && found[role] === undefined) found[role] = col;
  }
  return found;
}

/** First row (within the first 300) that reads like a BOQ header: a description and a quantity column, plus one more. */
export function detectHeader(grid: Grid): number | null {
  const last = Math.min(grid.rows.length, 300);
  for (let row = 1; row <= last; row++) {
    const roles = rolesInRow(grid, row);
    if (roles.description && roles.quantity && Object.keys(roles).length >= 3) return row;
  }
  return null;
}

export function guessColumns(grid: Grid, headerRow: number): Partial<ColumnMap> {
  return rolesInRow(grid, headerRow);
}

export function isCompleteColumns(columns: Partial<ColumnMap>): columns is ColumnMap {
  return Boolean(columns.itemNo && columns.description && columns.quantity && columns.unit && columns.cost)
    && (columns.total === undefined || columns.total === null || columns.total > 0);
}
