import "server-only";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { COMPANY, CHECKED_BY, textLines, type QuoteRow } from "@/features/estimates/utils/quotation";
import { ADVENTOR_BOLD, ADVENTOR_REGULAR, LOGO_JPEG } from "@/features/estimates/server/quotationAssets";

export type QuotationPdfInput = {
  project: { name: string; location: string | null; client: string | null };
  date: string;
  rows: QuoteRow[];
  projectCents: number;
  discountCents: number;
  vatCents: number;
  vatRate: number;
  grandCents: number;
  grandLabel: string;
  exclusions: string | null;
  terms: string | null;
  preparedBy: { name: string; title: string | null };
};

const A4 = { width: 595.28, height: 841.89 };
const LEFT = 40;
const RIGHT = A4.width - 40;
const BOTTOM = 40;
const BLACK = rgb(0, 0, 0);
const BLUE = rgb(0x4f / 255, 0x81 / 255, 0xbd / 255);
const GREEN = rgb(0x9b / 255, 0xbb / 255, 0x59 / 255);
// Item # · Description · Qty. · Unit · Unit cost · Total amount (the Excel's column widths)
const COLS = [62, 206, 60, 42, 72, 73];
const SIZE = 9;

/**
 * Base64 to a standalone byte array. A Buffer can be a slice of a shared memory pool, and pdf-lib
 * reads the JPEG from the start of that pool ("SOI not found in JPEG"); a copy starts at 0.
 */
const bytes = (base64: string) => Uint8Array.from(Buffer.from(base64, "base64"));

const money = (cents: number) => (cents / 100).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * BOQ quotation in the exact layout of the VACK Phase 2 workbook's BOQ tab (D-059): logo and
 * company block, blue/green rule, project details, bordered QUOTATION table, dotted total lines,
 * exclusions, terms and signatures, in a Century Gothic look-alike.
 */
export async function buildQuotationPdf(input: QuotationPdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(`BOQ - ${input.project.name}`, { showInWindowTitleBar: true });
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
  const draw = (value: string, x: number, font = regular, size = SIZE) =>
    page.drawText(safe(value, font), { x, y, size, font, color: BLACK });
  const drawRight = (value: string, xRight: number, font = regular, size = SIZE) => draw(value, xRight - width(value, font, size), font, size);
  const drawCenter = (value: string, xLeft: number, w: number, font = regular, size = SIZE) => draw(value, xLeft + (w - width(value, font, size)) / 2, font, size);
  const line = (x1: number, y1: number, x2: number, y2: number, thickness = 0.6, color = BLACK) =>
    page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness, color });
  const wrap = (value: string, font: PDFFont, size: number, max: number) => {
    const out: string[] = [];
    for (const paragraph of value.split("\n")) {
      let current = "";
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        const next = current ? `${current} ${word}` : word;
        if (width(next, font, size) <= max || !current) current = next;
        else { out.push(current); current = word; }
      }
      out.push(current);
    }
    return out;
  };
  const newPage = () => {
    page = doc.addPage([A4.width, A4.height]);
    pages.push(page);
    y = A4.height - 40;
  };
  const ensure = (height: number) => { if (y - height < BOTTOM) newPage(); };

  // Logo and company block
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

  // Blue / green / blue rule
  line(LEFT - 4, y, RIGHT, y, 1.6, BLUE);
  line(LEFT - 4, y - 3, RIGHT, y - 3, 2.2, GREEN);
  line(LEFT - 4, y - 6, RIGHT, y - 6, 1, BLUE);
  y -= 17;

  // Project details
  const details: [string, string, boolean][] = [
    ["PROJECT", input.project.name, false],
    ["LOCATION", input.project.location ?? "", false],
    ["OWNER", input.project.client ?? "", true],
    ["DATE", input.date, false],
  ];
  for (const [label, value, strong] of details) {
    draw(label, LEFT);
    const lines = wrap(value, strong ? bold : regular, SIZE, RIGHT - LEFT - 70);
    lines.forEach((text, index) => {
      if (index) y -= 11;
      draw(`${index ? "  " : ": "}${text}`, LEFT + 56, strong ? bold : regular);
    });
    y -= 12;
  }
  y -= 14;
  drawCenter("QUOTATION", LEFT, RIGHT - LEFT, bold, 9.5);
  y -= 18;

  // Table
  let edge = LEFT;
  const xs = COLS.map((w) => { const start = edge; edge += w; return start; });
  const tableRight = edge;
  const box = (top: number, bottom: number, heavy = false) => {
    const t = heavy ? 1.1 : 0.6;
    line(LEFT, bottom, tableRight, bottom, t);
    for (const x of [...xs, tableRight]) line(x, top, x, bottom, x === LEFT || x === tableRight ? 1.1 : 0.6);
  };
  const header = () => {
    const top = y;
    line(LEFT, top, tableRight, top, 1.1);
    y -= 9.5;
    ["ITEM #", "DESCRIPTION", "QTY.", "UNIT", "UNIT COST", "TOTAL AMOUNT"].forEach((label, index) => drawCenter(label, xs[index], COLS[index], bold, 8.5));
    y = top - 13;
    box(top, y, true);
  };
  header();
  input.rows.forEach((row, index) => {
    const lines = wrap(row.scope.toUpperCase(), regular, SIZE, COLS[1] - 4);
    const height = lines.length > 1 ? lines.length * 10 + 5 : 13;
    if (y - height < BOTTOM + 20) { newPage(); header(); }
    const top = y;
    const mid = top - height / 2 - 3;
    y = mid;
    drawCenter(row.itemNo, xs[0], COLS[0]);
    drawRight(row.quantity.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), xs[3] - 3);
    drawCenter(row.unit.toUpperCase(), xs[3], COLS[3]);
    drawRight(row.unitCents === null ? "-" : money(row.unitCents), xs[5] - 4);
    drawRight(money(row.amountCents), tableRight - 4);
    y = top - (lines.length > 1 ? 9.5 : 9.5);
    lines.forEach((text, i) => { draw(text, xs[1] + 2); if (i < lines.length - 1) y -= 10; });
    y = top - height;
    box(top, y, index === input.rows.length - 1);
  });
  y -= 22;

  // Totals with dotted leaders
  const dots = (from: number, to: number, font = regular) => {
    const dot = width(".", font);
    const count = Math.max(0, Math.floor((to - from) / dot));
    if (count) draw(".".repeat(count), from, font);
  };
  ensure(50);
  draw("TOTAL PROJECT COST", LEFT);
  dots(LEFT + width("TOTAL PROJECT COST") + 1, xs[5] - 4);
  drawRight(money(input.projectCents), tableRight - 4);
  y -= 13;
  if (input.discountCents) {
    drawRight("DISCOUNT:", xs[4] + 50);
    draw("-", xs[5] - 6);
    drawRight(money(input.discountCents), tableRight - 4);
    y -= 13;
  }
  if (input.vatCents) {
    drawRight(`VAT (${input.vatRate}%) INCLUDED:`, xs[4] + 50);
    drawRight(money(input.vatCents), tableRight - 4);
    y -= 13;
  }
  draw(input.grandLabel, LEFT, bold);
  dots(LEFT + width(input.grandLabel, bold) + 1, xs[5] - 20, bold);
  drawRight(money(input.grandCents), tableRight - 4, bold);
  y -= 34;

  // Exclusions and terms
  const list = (heading: string, items: string[]) => {
    if (!items.length) return;
    ensure(30);
    draw(heading, LEFT, bold);
    y -= 12;
    items.forEach((item, index) => {
      const lines = wrap(`${index + 1}. ${item}`, regular, SIZE, RIGHT - LEFT);
      ensure(lines.length * 11);
      lines.forEach((text) => { draw(text, LEFT); y -= 11; });
    });
    y -= 12;
  };
  list("EXCLUSIONS:", textLines(input.exclusions));
  list("TERMS AND CONDITIONS:", textLines(input.terms));

  // Signatures
  ensure(140);
  y -= 4;
  draw("Prepared by:", LEFT);
  y -= 30;
  draw(input.preparedBy.name.toUpperCase(), LEFT, bold);
  y -= 11;
  if (input.preparedBy.title) { draw(input.preparedBy.title, LEFT); y -= 11; }
  draw(COMPANY.shortName, LEFT);
  y -= 34;
  const approvedX = tableRight - 160;
  draw("Checked by:", LEFT);
  draw("Approved:", approvedX);
  y -= 30;
  draw(CHECKED_BY.name, LEFT, bold);
  line(approvedX, y - 3, tableRight, y - 3, 0.6);
  y -= 11;
  draw(CHECKED_BY.title, LEFT);
  draw("Owner/Authorized Representative", approvedX);
  y -= 11;
  draw(COMPANY.shortName, LEFT);

  pages.forEach((each, index) => {
    if (pages.length > 1) {
      const label = `Page ${index + 1} of ${pages.length}`;
      each.drawText(label, { x: RIGHT - regular.widthOfTextAtSize(label, 7), y: 22, size: 7, font: regular, color: rgb(0.4, 0.4, 0.4) });
    }
  });
  return doc.save();
}
