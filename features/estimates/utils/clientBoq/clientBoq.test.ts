// Client format (D-150). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadWorkbook, readGrid } from "@/features/estimates/server/clientBoqGrid";
import { buildClientWorkbook } from "@/features/estimates/server/clientBoqExcel";
import { buildClientBoqPdf } from "@/features/estimates/server/clientBoqPdf";
import { detectHeader, guessColumns, isCompleteColumns } from "./detect";
import { analyzeLayout, suggestDetails } from "./layout";
import { clientExportData, lineLetter } from "./exportData";
import type { ColumnMap, Grid, GridCell } from "./types";

const FIXTURE = new URL("../../../../scripts/demo-data/limketkai-aklatan-rfq.xlsx", import.meta.url);

async function aklatan() {
  const bytes = await readFile(FIXTURE);
  const { grid } = await readGrid(bytes);
  const header = detectHeader(grid)!;
  const columns = guessColumns(grid, header);
  assert.ok(isCompleteColumns(columns));
  return { bytes, grid, header, columns, layout: analyzeLayout(grid, header, columns)! };
}

// A small Probuild BOQ: two items, the first with two lines. CP 10% + OCM 10%.
const BOQ = [
  { itemNo: "I", scope: "Masonry works", quantity: "1", unit: "lot", directCents: 10000000,
    lines: [{ description: "CHB 4\"", quantity: "1906", unit: "pcs" }, { description: "Mason", quantity: "45", unit: "man-days" }] },
  { itemNo: "II", scope: "Painting works", quantity: "250", unit: "sqm", directCents: 5000000, lines: [] },
];
const quote = { pct1: 10, pct2: 10, discountCents: 1000000 };

test("finds the Aklatan header, columns and the parts of the sheet", async () => {
  const { header, columns, layout } = await aklatan();
  assert.equal(header, 45);
  assert.deepEqual(columns, { itemNo: 2, description: 3, quantity: 4, unit: 6, cost: 7, total: 8 });
  assert.equal(layout.itemRow, 46);
  assert.equal(layout.lineRow, 47);
  assert.equal(layout.tableEnd, 303);
  assert.equal(layout.summaryStart, 304);
  assert.equal(layout.summaryEnd, 313);
  assert.equal(layout.footerStart, 318);
  assert.deepEqual(layout.details.map((d) => [d.row, d.label]), [[6, "Subject"], [7, "Location"], [8, "Area"], [9, "Project Completion"]]);
  assert.deepEqual(layout.preparedBy, { row: 321, col: 2, titleRow: 322 });
});

test("the project's details and the estimator's name replace the client's", async () => {
  const { bytes, layout } = await aklatan();
  const details = suggestDetails(layout.details, { name: "VACK Building", location: "Upper Carmen, CDO", client: null, startDate: "2027-01-04", endDate: "2027-04-03" });
  // Subject, Location, Area (not in the project: left empty), Project Completion.
  assert.deepEqual(details.map((d) => d.value), ["VACK Building", "Upper Carmen, CDO", "", "90 calendar days"]);
  const data = { ...clientExportData(BOQ, quote, { mode: "exclusive", rate: 12 }), preparedBy: { name: "Julito Ochia", title: "Estimator" } };
  const { buffer } = await buildClientWorkbook(bytes, { ...layout, details }, data);
  const all = (await loadWorkbook(buffer)).getWorksheet(layout.sheet)!;
  const text = [...Array(all.rowCount).keys()].map((i) => all.getRow(i + 1).values?.toString() ?? "").join(" ");
  assert.match(text, /Location: Upper Carmen, CDO/);
  assert.match(text, /JULITO OCHIA[^]*Estimator/);
  assert.ok(!/KHURT/.test(text));
});

test("export data: selling price on items, lines numbered under them, our totals", () => {
  const data = clientExportData(BOQ, quote, { mode: "exclusive", rate: 12 });
  assert.equal(data.items[0].unitCents, 12000000);
  assert.equal(data.items[1].unitCents, 24000);
  assert.deepEqual(data.items[0].lines.map((line) => line.itemNo), ["I.a", "I.b"]);
  assert.deepEqual(data.totals.map((t) => [t.label, t.cents]), [
    ["TOTAL PROJECT COST", 18000000], ["LESS: DISCOUNT", -1000000], ["GRAND TOTAL (VAT EXCLUSIVE)", 17000000],
  ]);
  assert.equal(lineLetter(26), "aa");
});

test("the client's workbook gets our BOQ in their table, our totals, and keeps their top and signatures", async () => {
  const { bytes, layout } = await aklatan();
  const data = clientExportData(BOQ, quote, { mode: "exclusive", rate: 12 });
  const { buffer, tableEnd } = await buildClientWorkbook(bytes, layout, data);
  const sheet = (await loadWorkbook(buffer)).getWorksheet(layout.sheet)!;
  const text = (address: string) => String(sheet.getCell(address).value ?? "");
  // Top untouched.
  assert.match(text("B3"), /LIMKETKAI/i);
  assert.equal(text("B45"), "ITEM");
  assert.equal(sheet.getImages().length, 1);
  // Our table.
  assert.equal(text("B46"), "I");
  assert.equal(text("C46"), "Masonry works");
  assert.equal(sheet.getCell("G46").value, 120000);
  assert.equal(sheet.getCell("H46").formula, "D46*G46");
  assert.equal(text("B47"), "I.a");
  assert.equal(sheet.getCell("D47").value, 1906);
  assert.equal(sheet.getCell("G47").value, null);
  assert.equal(text("B49"), "II");
  assert.equal(tableEnd, 49);
  // Their look: item rows bold, lines not.
  assert.equal(sheet.getCell("C46").font?.bold, true);
  assert.ok(!sheet.getCell("C47").font?.bold);
  // Our totals after one blank row, their summary gone.
  assert.equal(text("C51"), "TOTAL PROJECT COST");
  assert.equal(sheet.getCell("H51").value, 180000);
  assert.equal(text("C53"), "GRAND TOTAL (VAT EXCLUSIVE)");
  assert.equal(sheet.getCell("H53").value, 170000);
  const all = [...Array(sheet.rowCount).keys()].map((i) => sheet.getRow(i + 1).values?.toString() ?? "").join(" ");
  assert.ok(!/PROFIT|Contingency|Wash Sand/.test(all));
  // Signatures follow.
  assert.match(all, /Prepared by:[^]*KHURT CHRISTINE P\. LIM[^]*Checked by:[^]*ENGR\. RUEL T\. DUMAGUIT/);
  assert.ok(sheet.pageSetup.printArea?.startsWith("B2:H"));
});

test("the client-format PDF is drawn from the filled workbook", async () => {
  const { bytes, layout } = await aklatan();
  const { buffer } = await buildClientWorkbook(bytes, layout, clientExportData(BOQ, quote, { mode: "inclusive", rate: 12 }));
  const pdf = await buildClientBoqPdf(buffer, layout, { title: "Aklatan" });
  assert.equal(Buffer.from(pdf.slice(0, 5)).toString(), "%PDF-");
});

const cell = (text: string, num: number | null = null): GridCell => ({ text, num, bold: false, formula: false });
function synthetic(rows: (string | number)[][]): Grid {
  return { sheet: "Sheet1", colWidths: [], merges: [], rows: rows.map((row) => row.map((v) => (v === "" ? null : typeof v === "number" ? cell(String(v), v) : cell(v)))) };
}

test("a sheet without a summary or signatures", () => {
  const grid = synthetic([["ITEM", "DESCRIPTION", "QTY", "UNIT", "COST", "TOTAL"], ["1", "Works", 1, "lot", 5, 5], ["1.a", "Cement", 3, "bags", "", ""]]);
  const columns = guessColumns(grid, 1) as ColumnMap;
  const layout = analyzeLayout(grid, 1, columns)!;
  assert.deepEqual([layout.itemRow, layout.lineRow, layout.tableEnd, layout.summaryStart, layout.footerStart], [2, 3, 3, null, null]);
});
