/**
 * Export to Excel (D-048): one sheet with the rows as filtered on screen.
 * Runs in the browser; exceljs is loaded only when the button is pressed.
 * Money columns are numbers (pesos, 2 decimals) so Excel can sum them.
 */

export type ExcelColumn<Row> = {
  header: string;
  width?: number;
  money?: boolean;
  value: (row: Row) => string | number | null;
};

export async function downloadExcel<Row>(fileName: string, sheetName: string, columns: ExcelColumn<Row>[], rows: Row[]) {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName.slice(0, 31));
  sheet.columns = columns.map((column, index) => ({
    header: column.header,
    key: String(index),
    width: column.width ?? 18,
    style: column.money ? { numFmt: "#,##0.00" } : undefined,
  }));
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  for (const row of rows) {
    sheet.addRow(Object.fromEntries(columns.map((column, index) => [String(index), column.value(row)])));
  }
  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Cents → pesos as a number, for Excel cells. */
export const centsToNumber = (cents: number) => Math.round(cents) / 100;
