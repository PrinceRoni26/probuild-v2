/**
 * Client format (D-150): a client's BOQ Excel used as the layout for printing Probuild's BOQ.
 * The sheet is read into a plain grid; rows and columns are 1-based, like Excel.
 */

export type GridCell = {
  /** What Excel shows (so 3.10 stays "3.10"). */
  text: string;
  /** The number in the cell (or a formula's last result), else null. */
  num: number | null;
  bold: boolean;
  formula: boolean;
};

export type GridMerge = { top: number; left: number; bottom: number; right: number };

export type Grid = {
  sheet: string;
  /** rows[r - 1][c - 1]; null for empty cells and the hidden parts of merged cells. */
  rows: (GridCell | null)[][];
  /** Excel column widths (characters), one per column. */
  colWidths: number[];
  merges: GridMerge[];
};

export type ColumnMap = {
  itemNo: number;
  description: number;
  quantity: number;
  unit: number;
  /** Unit cost (our unit price goes here). */
  cost: number;
  total: number | null;
};

/**
 * Where things are in the client's sheet. Rows above the header (title, notes) and from
 * `footerStart` down (signatures) are kept; the table and their summary are replaced.
 */
export type ClientLayout = {
  sheet: string;
  headerRow: number;
  columns: ColumnMap;
  /** Last row of their BOQ table. */
  tableEnd: number;
  /** A priced row (bold lot line): its look is used for our BOQ items. */
  itemRow: number;
  /** An unpriced row under it: its look is used for our lines. */
  lineRow: number;
  /** Their summary rows (e.g. MATERIAL COST … GRAND TOTAL), replaced by our totals; null if none. */
  summaryStart: number | null;
  summaryEnd: number | null;
  /** First and last row of what comes after (signatures); null if nothing. */
  footerStart: number | null;
  footerEnd: number | null;
  /** "Label: value" lines above the table (Subject, Location, Area…), with the value to print. */
  details: SheetDetail[];
  /** Where the name under "Prepared by" is (and the title under it); filled with the estimator's. */
  preparedBy: { row: number; col: number; titleRow: number | null } | null;
};

export type SheetDetail = { row: number; col: number; label: string; value: string };

/** One BOQ item as printed: selling price on the item; its lines show quantity and unit only. */
export type ExportItem = {
  itemNo: string;
  scope: string;
  quantity: number;
  unit: string;
  unitCents: number | null;
  amountCents: number;
  lines: { itemNo: string; description: string; quantity: number; unit: string }[];
};

export type ExportTotal = { label: string; cents: number; strong: boolean };

export type ExportData = {
  items: ExportItem[];
  totals: ExportTotal[];
  /** The estimator, printed under "Prepared by". */
  preparedBy?: { name: string; title: string | null } | null;
};
