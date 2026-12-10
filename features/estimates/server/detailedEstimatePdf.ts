import "server-only";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { COMPANY } from "@/features/estimates/utils/quotation";
import type { DetailedItem } from "@/features/estimates/utils/detailedEstimate";
import { ADVENTOR_BOLD, ADVENTOR_REGULAR, LOGO_JPEG } from "@/features/estimates/server/quotationAssets";

export type DetailedPdfInput = {
  project: { name: string; location: string | null; client: string | null };
  date: string;
  items: DetailedItem[];
  /** Names and % of the indirect lines, e.g. 10% CP, 10% OCM, 2% VAT (shown "-" when off). */
  indirect: { label: string; pct: number; applied: boolean }[];
  totals: {
    directCents: number; indirectCents: number; projectCents: number; discountCents: number;
    vatCents: number; vatRate: number; grandCents: number; grandLabel: string;
  };
  preparedBy: { name: string; title: string | null };
};

const A4 = { width: 595.28, height: 841.89 };
const LEFT = 40;
const RIGHT = A4.width - 40;
const BOTTOM = 40;
const BLACK = rgb(0, 0, 0);
const GREY = rgb(0.38, 0.38, 0.38);
const SHADE = rgb(0.93, 0.95, 0.95);
const BLUE = rgb(0x4f / 255, 0x81 / 255, 0xbd / 255);
const GREEN = rgb(0x9b / 255, 0xbb / 255, 0x59 / 255);
// Description · Qty. · Unit · Unit cost · Amount
const COLS = [215, 60, 45, 90, 105];
const SIZE = 8.5;

const bytes = (base64: string) => Uint8Array.from(Buffer.from(base64, "base64"));
const money = (cents: number) => (cents / 100).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qty = (value: number) => value.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Detailed estimate (D-134) in the layout of the VACK workbook's DE tab: for each BOQ item, its
 * A. Material, B. Labor, C. Equipment (and D. Other) lines with quantity, unit cost and amount,
 * the section subtotals, total direct cost, each indirect line, total indirect cost and the total
 * cost of the item; then the project totals as on the quotation.
 */
export async function buildDetailedEstimatePdf(input: DetailedPdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(`DE - ${input.project.name}`, { showInWindowTitleBar: true });
  doc.setCreator(COMPANY.name);
  const regular = await doc.embedFont(bytes(ADVENTOR_REGULAR), { subset: false });
  const bold = await doc.embedFont(bytes(ADVENTOR_BOLD), { subset: false });
  const logo = await doc.embedJpg(bytes(LOGO_JPEG));

  const pages: PDFPage[] = [];
  let page = doc.addPage([A4.width, A4.height]);
  pages.push(page);
  let y = A4.height - 40;

  const safe = (value: string, font: PDFFont) =>
    [...value.replace(/₱/g, "P")].map((ch) => { try { font.encodeText(ch); return ch; } catch { return "?"; } }).join("");
  const width = (value: string, font = regular, size = SIZE) => font.widthOfTextAtSize(safe(value, font), size);
  const draw = (value: string, x: number, font = regular, size = SIZE, color = BLACK) =>
    page.drawText(safe(value, font), { x, y, size, font, color });
  const drawRight = (value: string, xRight: number, font = regular, size = SIZE) => draw(value, xRight - width(value, font, size), font, size);
  const drawCenter = (value: string, xLeft: number, w: number, font = regular, size = SIZE) => draw(value, xLeft + (w - width(value, font, size)) / 2, font, size);
  const line = (x1: number, y1: number, x2: number, y2: number, thickness = 0.6, color = BLACK) =>
    page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness, color });
  const wrap = (value: string, font: PDFFont, size: number, max: number) => {
    const out: string[] = [];
    let current = "";
    for (const word of value.split(/\s+/).filter(Boolean)) {
      const next = current ? `${current} ${word}` : word;
      if (width(next, font, size) <= max || !current) current = next;
      else { out.push(current); current = word; }
    }
    out.push(current);
    return out;
  };

  let edge = LEFT;
  const xs = COLS.map((w) => { const start = edge; edge += w; return start; });
  const tableRight = edge;
  const AMOUNT_RIGHT = tableRight - 4;

  const tableHeader = () => {
    const top = y;
    page.drawRectangle({ x: LEFT, y: top - 13, width: tableRight - LEFT, height: 13, color: SHADE });
    line(LEFT, top, tableRight, top, 1);
    y -= 9.5;
    ["DESCRIPTION", "QTY.", "UNIT", "UNIT COST", "AMOUNT"].forEach((label, index) => drawCenter(label, xs[index], COLS[index], bold, 8));
    y = top - 13;
    line(LEFT, y, tableRight, y, 0.6);
  };
  const newPage = (withHeader: boolean) => {
    page = doc.addPage([A4.width, A4.height]);
    pages.push(page);
    y = A4.height - 40;
    if (withHeader) tableHeader();
  };
  const ensure = (height: number, withHeader = true) => { if (y - height < BOTTOM + 10) newPage(withHeader); };

  // Letterhead, as on the quotation (D-059).
  const logoH = 50;
  const logoW = (logo.width / logo.height) * logoH;
  page.drawImage(logo, { x: LEFT + 18, y: y - logoH, width: logoW, height: logoH });
  const centerX = LEFT + 80;
  const centerW = RIGHT - LEFT - 160;
  y -= 10;
  drawCenter(COMPANY.name, centerX, centerW, bold, 9.5);
  y -= 11;
  drawCenter(COMPANY.address, centerX, centerW, bold, 8);
  y -= 9.5;
  drawCenter(COMPANY.phone, centerX, centerW, bold, 8);
  y -= 9.5;
  drawCenter(`Email: ${COMPANY.email}`, centerX, centerW, bold, 8);
  y = A4.height - 40 - logoH - 12;
  line(LEFT - 4, y, RIGHT, y, 1.6, BLUE);
  line(LEFT - 4, y - 3, RIGHT, y - 3, 2.2, GREEN);
  line(LEFT - 4, y - 6, RIGHT, y - 6, 1, BLUE);
  y -= 17;

  const details: [string, string, boolean][] = [
    ["PROJECT", input.project.name, false],
    ["LOCATION", input.project.location ?? "", false],
    ["OWNER", input.project.client ?? "", true],
    ["DATE", input.date, false],
  ];
  for (const [label, value, strong] of details) {
    draw(label, LEFT, regular, 9);
    wrap(value, strong ? bold : regular, 9, RIGHT - LEFT - 70).forEach((text, index) => {
      if (index) y -= 11;
      draw(`${index ? "  " : ": "}${text}`, LEFT + 56, strong ? bold : regular, 9);
    });
    y -= 12;
  }
  y -= 10;
  drawCenter("DETAILED ESTIMATE", LEFT, RIGHT - LEFT, bold, 10);
  y -= 16;

  /** One amount row: label on the left (indented), amount in the last column. */
  const sumRow = (label: string, cents: number | null, { strong = false, shade = false } = {}) => {
    ensure(13);
    const top = y;
    if (shade) page.drawRectangle({ x: LEFT, y: top - 13, width: tableRight - LEFT, height: 13, color: SHADE });
    y -= 9.5;
    draw(label, xs[0] + 14, strong ? bold : regular);
    drawRight(cents === null ? "-" : money(cents), AMOUNT_RIGHT, strong ? bold : regular);
    y = top - 13;
    line(LEFT, y, tableRight, y, 0.3, GREY);
  };

  for (const item of input.items) {
    // Keep the item title with its first rows.
    ensure(70, false);
    const titleLines = wrap(`${item.itemNo}. ${item.scope.toUpperCase()}`, bold, 9, RIGHT - LEFT - 120);
    titleLines.forEach((text, index) => {
      y -= 10;
      draw(text, LEFT, bold, 9);
      if (index === 0) drawRight(`${qty(item.quantity)} ${item.unit.toUpperCase()}`, RIGHT, bold, 9);
    });
    y -= 8;
    tableHeader();

    if (item.sections.length === 0) {
      ensure(13);
      y -= 9.5;
      draw("No materials yet.", xs[0] + 4, regular, SIZE, GREY);
      y -= 3.5;
    }
    for (const section of item.sections) {
      ensure(26);
      y -= 10;
      draw(`${section.letter}. ${section.title.toUpperCase()}`, xs[0] + 4, bold);
      y -= 4;
      for (const row of section.lines) {
        const text = row.location ? `${row.description} (${row.location})` : row.description;
        const lines = wrap(text, regular, SIZE, COLS[0] - 18);
        const height = lines.length * 10 + 3;
        ensure(height);
        const top = y;
        y -= 9.5;
        lines.forEach((part, index) => { draw(part, xs[0] + 12); if (index < lines.length - 1) y -= 10; });
        const first = top - 9.5;
        const saved = y;
        y = first;
        drawRight(qty(row.quantity), xs[2] - 4);
        drawCenter(row.unit.toUpperCase(), xs[2], COLS[2]);
        drawRight(money(row.unitCents), xs[4] - 4);
        drawRight(money(row.amountCents), AMOUNT_RIGHT);
        y = Math.min(saved, first) - 3.5;
      }
      sumRow(`Subtotal ${section.letter}`, section.subtotalCents, { strong: true });
    }

    const letters = item.sections.map((section) => section.letter).filter((letter) => letter !== "D").join("+") || "A+B+C";
    sumRow(`Total direct cost (${letters})`, item.cost.directCents, { strong: true });
    const parts = [item.cost.indirect1Cents, item.cost.indirect2Cents, item.cost.indirect3Cents];
    input.indirect.forEach((indirect, index) => {
      sumRow(`${indirect.pct}% ${indirect.label}`, indirect.applied ? parts[index] : null);
    });
    sumRow("Total indirect cost", item.cost.indirectCents, { strong: true });
    sumRow("Total cost item (direct + indirect cost)", item.cost.totalCents, { strong: true });
    sumRow(`TOTAL COST OF ITEM (${item.itemNo})`, item.cost.totalCents, { strong: true, shade: true });
    line(LEFT, y, tableRight, y, 1);
    y -= 18;
  }

  // Project totals
  const total = (label: string, cents: number, strong = false, minus = false) => {
    ensure(14, false);
    y -= 10;
    draw(label, LEFT, strong ? bold : regular, 9);
    drawRight(`${minus ? "- " : ""}${money(cents)}`, AMOUNT_RIGHT, strong ? bold : regular, 9);
    y -= 4;
  };
  ensure(90, false);
  line(LEFT, y, tableRight, y, 1);
  y -= 4;
  total("TOTAL DIRECT COST", input.totals.directCents);
  total("TOTAL INDIRECT COST", input.totals.indirectCents);
  total("TOTAL PROJECT COST", input.totals.projectCents, true);
  if (input.totals.discountCents) total("DISCOUNT", input.totals.discountCents, false, true);
  if (input.totals.vatCents) total(`VAT (${input.totals.vatRate}%) INCLUDED`, input.totals.vatCents);
  total(input.totals.grandLabel, input.totals.grandCents, true);
  y -= 22;

  // Keep the signature with the totals unless it truly does not fit.
  if (y - 45 < BOTTOM) newPage(false);
  draw("Prepared by:", LEFT, regular, 9);
  y -= 28;
  draw(input.preparedBy.name.toUpperCase(), LEFT, bold, 9);
  y -= 11;
  if (input.preparedBy.title) { draw(input.preparedBy.title, LEFT, regular, 9); y -= 11; }
  draw(COMPANY.shortName, LEFT, regular, 9);

  pages.forEach((each, index) => {
    const label = `Detailed estimate · ${input.project.name} · Page ${index + 1} of ${pages.length}`;
    const text = safe(label, regular);
    each.drawText(text, { x: RIGHT - regular.widthOfTextAtSize(text, 7), y: 22, size: 7, font: regular, color: GREY });
  });
  return doc.save();
}
