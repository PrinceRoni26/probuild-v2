import "server-only";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { COMPANY } from "@/features/estimates/utils/quotation";
import type { DetailedItem } from "@/features/estimates/utils/detailedEstimate";
import { ADVENTOR_BOLD, ADVENTOR_REGULAR } from "@/features/estimates/server/quotationAssets";

export type DetailedPdfInput = {
  project: { name: string; location: string | null; client: string | null };
  date: string;
  items: DetailedItem[];
  /** Names and % of the indirect lines, e.g. 10% CP, 10% OCM, 2% VAT (shown "-" when off). */
  indirect: { label: string; pct: number; applied: boolean }[];
  preparedBy: { name: string; title: string | null };
};

const A4 = { width: 595.28, height: 841.89 };
const LEFT = 48;
const RIGHT = A4.width - 40;
const BOTTOM = 48;
const BLACK = rgb(0, 0, 0);
const WHITE = rgb(1, 1, 1);
const BAND = rgb(0, 0x70 / 255, 0xc0 / 255); // the Excel's blue "TOTAL COST OF ITEM" bar
const SIZE = 8.5;
const LINE = 11.5;

// Columns, like the DE sheet: DESCRIPTION · UNIT · QUANTITY · UNIT COST · AMOUNT
const COL = { unitCenter: 330, qtyRight: 405, costRight: 478, amountRight: RIGHT, peso: 488 };

const bytes = (base64: string) => Uint8Array.from(Buffer.from(base64, "base64"));
const money = (cents: number) => (cents / 100).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const moneyOrDash = (cents: number) => (cents ? money(cents) : "-");
/** 2040 · 48.2 · 55 (no trailing zeros), as the estimator typed it. */
const qty = (value: number) => value.toLocaleString("en-PH", { maximumFractionDigits: 2, useGrouping: false });

/**
 * Detailed cost estimates in the plain layout of the estimator's VACK DE sheet (D-148): no letterhead,
 * one page per BOQ item, no table borders. Each page: the project lines, "DETAILED COST ESTIMATES",
 * the item block (no., description, quantity, unit, unit cost, total cost), the DESCRIPTION · UNIT ·
 * QUANTITY · UNIT COST · AMOUNT table with A. MATERIAL COST (with location headings), B. LABOR and
 * C. EQUIPMENT and their sub-totals, the direct and indirect totals, the blue "TOTAL COST OF ITEM"
 * bar, and Prepared by / Approved.
 */
export async function buildDetailedEstimatePdf(input: DetailedPdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(`Detailed cost estimates - ${input.project.name}`);
  doc.setCreator(COMPANY.name);
  const regular = await doc.embedFont(bytes(ADVENTOR_REGULAR), { subset: false });
  const bold = await doc.embedFont(bytes(ADVENTOR_BOLD), { subset: false });

  let page: PDFPage = doc.addPage([A4.width, A4.height]);
  let y = A4.height - 48;

  const safe = (value: string, font: PDFFont) =>
    [...value.replace(/₱/g, "P")].map((ch) => { try { font.encodeText(ch); return ch; } catch { return "?"; } }).join("");
  const width = (value: string, font = regular, size = SIZE) => font.widthOfTextAtSize(safe(value, font), size);
  const draw = (value: string, x: number, font = regular, size = SIZE, color = BLACK) =>
    page.drawText(safe(value, font), { x, y, size, font, color });
  const drawRight = (value: string, xRight: number, font = regular, size = SIZE, color = BLACK) =>
    draw(value, xRight - width(value, font, size), font, size, color);
  const drawCenter = (value: string, xCenter: number, font = regular, size = SIZE) =>
    draw(value, xCenter - width(value, font, size) / 2, font, size);
  /** The peso sign: a P with a line through it (the font has no ₱). */
  const peso = (x: number) => {
    draw("P", x);
    const w = width("P");
    page.drawLine({ start: { x: x - 0.8, y: y + 3.2 }, end: { x: x + w + 0.8, y: y + 3.2 }, thickness: 0.5, color: BLACK });
  };
  const wrap = (value: string, font: PDFFont, max: number, size = SIZE) => {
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

  const header = (item: DetailedItem, continued: boolean) => {
    const rows: [string, string, boolean][] = [
      ["PROJECT", input.project.name.toUpperCase(), false],
      ["LOCATION", input.project.location ?? "", false],
      ["OWNER", input.project.client ?? "", true],
      ["DATE", input.date, false],
    ];
    for (const [label, value, strong] of rows) {
      draw(label, LEFT, regular, 9);
      wrap(value, strong ? bold : regular, RIGHT - LEFT - 70, 9).forEach((text, index) => {
        if (index) y -= 11;
        draw(`${index ? "  " : ": "}${text}`, LEFT + 52, strong ? bold : regular, 9);
      });
      y -= 11;
    }
    y -= 9;
    draw(continued ? "DETAILED COST ESTIMATES (continued)" : "DETAILED COST ESTIMATES", LEFT + 52, regular, 9);
    y -= 22;
    draw("Item no.", LEFT, regular, 9);
    draw(item.itemNo, LEFT + 60, regular, 9);
    y -= 11;
    if (!continued) {
      draw("Description", LEFT, regular, 9);
      wrap(item.scope.toUpperCase(), regular, RIGHT - LEFT - 70, 9).forEach((text, index) => {
        if (index) y -= 11;
        draw(`${index ? "  " : ": "}${text}`, LEFT + 52, regular, 9);
      });
      y -= 11;
      const block: [string, string][] = [
        ["Quantity", money(Math.round(item.quantity * 100))],
        ["Unit", item.unit.toUpperCase()],
        ["Unit Cost", item.unitCents === null ? "-" : money(item.unitCents)],
        ["Total Cost", money(item.cost.totalCents)],
      ];
      for (const [label, value] of block) {
        draw(label, LEFT, regular, 9);
        draw(":", LEFT + 52, regular, 9);
        drawRight(value, 260, regular, 9);
        y -= 11;
      }
    }
    y -= 4;
    draw("DESCRIPTION", LEFT + 4);
    drawCenter("UNIT", COL.unitCenter);
    drawRight("QUANTITY", COL.qtyRight);
    drawRight("UNIT COST", COL.costRight);
    drawRight("AMOUNT", COL.amountRight);
    y -= LINE + 2;
  };

  /** Under the totals, like the Excel; on a page that continues, at the bottom. */
  const signature = (atBottom = false) => {
    if (atBottom || y - 70 < BOTTOM) y = BOTTOM + 70;
    draw("Prepared by:", LEFT + 14, regular, 9);
    draw("Approved:", 300, regular, 9);
    y -= 32;
    draw(input.preparedBy.name.toUpperCase(), LEFT + 14, bold, 9);
    y -= 11;
    if (input.preparedBy.title) draw(input.preparedBy.title, LEFT + 14, regular, 9);
    draw("Owner/Authorized Representative", 300, regular, 9);
    y -= 11;
    draw(COMPANY.shortName, LEFT + 14, regular, 9);
  };

  /** Room for `rows` more rows above the signature; otherwise sign this page and continue on a new one. */
  const room = (rows: number, item: DetailedItem) => {
    if (y - rows * LINE < BOTTOM + 90) {
      signature(true);
      page = doc.addPage([A4.width, A4.height]);
      y = A4.height - 48;
      header(item, true);
    }
  };

  input.items.forEach((item, itemIndex) => {
    if (itemIndex > 0) {
      page = doc.addPage([A4.width, A4.height]);
      y = A4.height - 48;
    }
    header(item, false);

    for (const section of item.sections) {
      room(3, item);
      draw(`${section.letter}.  ${section.title}`, LEFT + 6);
      y -= LINE;
      for (const group of section.groups) {
        if (group.location) {
          room(2, item);
          draw(group.location.toUpperCase(), LEFT + 22, bold);
          y -= LINE;
        }
        for (const line of group.lines) {
          const indent = LEFT + (group.location ? 34 : 26);
          const lines = wrap(line.description.toUpperCase(), regular, COL.unitCenter - 28 - indent);
          room(lines.length, item);
          drawCenter(line.unit.toUpperCase(), COL.unitCenter);
          drawRight(qty(line.quantity), COL.qtyRight);
          drawRight(moneyOrDash(line.unitCents), COL.costRight);
          drawRight(moneyOrDash(line.amountCents), COL.amountRight);
          lines.forEach((text, index) => {
            if (index) y -= LINE;
            draw(text, indent);
          });
          y -= LINE;
        }
      }
      y -= 4;
      room(2, item);
      draw("Sub-total", LEFT + 40);
      peso(COL.peso);
      if (section.subtotalCents) drawRight(money(section.subtotalCents), COL.amountRight, bold);
      y -= LINE + 8;
    }

    room(9, item);
    const letters = item.sections.filter((section) => section.letter !== "D").map((section) => section.letter).join("+");
    const labelRight = 320;
    drawRight(`TOTAL DIRECT COST= (${letters})`, labelRight);
    peso(COL.peso);
    drawRight(money(item.cost.directCents), COL.amountRight, bold);
    y -= LINE;
    const parts = [item.cost.indirect1Cents, item.cost.indirect2Cents, item.cost.indirect3Cents];
    input.indirect.forEach((indirect, index) => {
      drawRight(`${indirect.pct}%   ${indirect.label}`, labelRight - 20);
      peso(COL.qtyRight - 25);
      drawRight(indirect.applied ? money(parts[index]) : "-", COL.costRight);
      y -= LINE;
    });
    drawRight("TOTAL INDIRECT COST= (E+F+G)", labelRight);
    peso(COL.peso);
    drawRight(money(item.cost.indirectCents), COL.amountRight, bold);
    y -= LINE + 10;
    draw("TOTAL COST ITEM (DIRECT + INDIRECT COST)", LEFT);
    peso(COL.peso);
    drawRight(money(item.cost.totalCents), COL.amountRight, bold);
    y -= LINE + 8;
    page.drawRectangle({ x: LEFT - 2, y: y - 3.5, width: RIGHT - LEFT + 4, height: 13, color: BAND });
    draw(`TOTAL COST OF ITEM (${item.itemNo})`, LEFT, bold, SIZE, WHITE);
    drawRight(money(item.cost.totalCents), COL.amountRight, bold, SIZE, WHITE);
    y -= 26;
    signature();
  });

  return doc.save();
}
