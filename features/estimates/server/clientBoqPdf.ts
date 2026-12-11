import "server-only";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type ExcelJS from "exceljs";
import { loadWorkbook } from "@/features/estimates/server/clientBoqGrid";
import { SANS_BOLD, SANS_REGULAR, SYMBOLS } from "@/features/estimates/server/clientBoqFonts";
import { colorOf, fillOf, shownValue, themeColors, type Rgb } from "@/features/estimates/server/clientBoqPdfStyle";

const bytes = (base64: string) => Uint8Array.from(Buffer.from(base64, "base64"));
const PAPER: Record<number, [number, number]> = { 1: [612, 792], 5: [612, 1008], 9: [595.28, 841.89], 8: [841.89, 1190.55] };
const PAD = 2.5;
const EMU_PER_PT = 12700;

type Box = { top: number; left: number; bottom: number; right: number };
type Fonts = { regular: PDFFont; bold: PDFFont; symbols: PDFFont };

/** Column letters to number: "B" -> 2. */
const colNumber = (letters: string) => [...letters.toUpperCase()].reduce((total, ch) => total * 26 + ch.charCodeAt(0) - 64, 0);

function printRange(sheet: ExcelJS.Worksheet): Box {
  const area = /^\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d+)$/.exec(sheet.pageSetup.printArea?.split(",")[0] ?? "");
  if (area) return { left: colNumber(area[1]), top: Number(area[2]), right: colNumber(area[3]), bottom: Number(area[4]) };
  let right = 1;
  let bottom = 1;
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    row.eachCell({ includeEmpty: false }, (cell, col) => {
      if (cell.value !== null && cell.value !== "") { right = Math.max(right, col); bottom = Math.max(bottom, rowNumber); }
    });
  });
  return { left: 1, top: 1, right: Math.min(right, 30), bottom };
}

function mergesOf(sheet: ExcelJS.Worksheet): Box[] {
  const merges = (sheet as unknown as { _merges: Record<string, { model?: Box }> })._merges ?? {};
  return Object.values(merges).map((merge) => merge.model).filter((box): box is Box => Boolean(box));
}

/** Text drawn in runs, so characters the main font lacks (✓, ☐) come from the symbols font. */
function runs(text: string, font: PDFFont, symbols: PDFFont) {
  // Embedded fonts quietly draw an empty box for a missing glyph, so ask the font itself.
  const can = (f: PDFFont, ch: string) =>
    (f as unknown as { embedder: { font: { hasGlyphForCodePoint: (cp: number) => boolean } } }).embedder.font.hasGlyphForCodePoint(ch.codePointAt(0)!);
  const out: { text: string; font: PDFFont }[] = [];
  for (const ch of text) {
    const use = can(font, ch) || !can(symbols, ch) ? font : symbols;
    const safe = use === font && !can(font, ch) ? "?" : ch;
    const last = out[out.length - 1];
    if (last && last.font === use) last.text += safe; else out.push({ text: safe, font: use });
  }
  return out;
}
const widthOf = (text: string, font: PDFFont, symbols: PDFFont, size: number) =>
  runs(text, font, symbols).reduce((total, run) => total + run.font.widthOfTextAtSize(run.text, size), 0);

function wrap(text: string, max: number, measure: (value: string) => number) {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let current = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = current ? `${current} ${word}` : word;
      if (measure(next) <= max || !current) current = next;
      else { lines.push(current); current = word; }
    }
    lines.push(current);
  }
  return lines;
}

/**
 * The client-format BOQ as a PDF (D-150), drawn from the workbook Probuild filled, the way Excel
 * prints it: its print area and page setup (fit to width), column widths, row heights, merged
 * cells, fills, borders, fonts, alignment, number formats (₱ 150,000.00) and the logo.
 */
export async function buildClientBoqPdf(filled: Buffer, layout: { sheet: string }, meta: { title: string }): Promise<Uint8Array> {
  const workbook = await loadWorkbook(filled);
  const sheet = workbook.getWorksheet(layout.sheet) ?? workbook.worksheets[0];
  const theme = themeColors(workbook);
  const range = printRange(sheet);
  const merges = mergesOf(sheet);
  const masterOf = new Map<string, Box>();
  const hiddenCells = new Set<string>();
  for (const box of merges) {
    masterOf.set(`${box.top}:${box.left}`, box);
    for (let r = box.top; r <= box.bottom; r++) for (let c = box.left; c <= box.right; c++) if (r !== box.top || c !== box.left) hiddenCells.add(`${r}:${c}`);
  }

  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(meta.title, { showInWindowTitleBar: true });
  const fonts: Fonts = {
    regular: await doc.embedFont(bytes(SANS_REGULAR), { subset: true }),
    bold: await doc.embedFont(bytes(SANS_BOLD), { subset: true }),
    symbols: await doc.embedFont(bytes(SYMBOLS), { subset: true }),
  };

  // Page and scale, like Excel's "fit to page width".
  const setup = sheet.pageSetup;
  const paper = PAPER[setup.paperSize ?? 9] ?? PAPER[9];
  const [pageW, pageH] = setup.orientation === "landscape" ? [paper[1], paper[0]] : paper;
  const margins = { left: (setup.margins?.left ?? 0.7) * 72, right: (setup.margins?.right ?? 0.7) * 72, top: (setup.margins?.top ?? 0.75) * 72, bottom: (setup.margins?.bottom ?? 0.75) * 72 };
  const colWidth = (col: number) => {
    const column = sheet.getColumn(col);
    if (column.hidden) return 0;
    return ((column.width ?? 8.43) * 7 + 5) * 0.75;
  };
  const cols = Array.from({ length: range.right - range.left + 1 }, (_, i) => range.left + i);
  const naturalWidth = cols.reduce((total, col) => total + colWidth(col), 0);
  const printable = pageW - margins.left - margins.right;
  const scale = setup.fitToPage && setup.fitToWidth ? Math.min(1, printable / naturalWidth) : (setup.scale ?? 100) / 100;
  const colX = new Map<number, number>();
  let x = margins.left;
  for (const col of [...cols, range.right + 1]) { colX.set(col, x); x += colWidth(col) * scale; }

  // Row heights; rows with wrapped text grow to fit, as Excel does when a row has no fixed height.
  const defaultHeight = sheet.properties.defaultRowHeight ?? 15;
  const heights = new Map<number, number>();
  for (let r = range.top; r <= range.bottom; r++) {
    const row = sheet.getRow(r);
    if (row.hidden) { heights.set(r, 0); continue; }
    let height = (row.height ?? defaultHeight) * scale;
    for (const col of cols) {
      const key = `${r}:${col}`;
      if (hiddenCells.has(key)) continue;
      const cell = row.getCell(col);
      const box = masterOf.get(key);
      if (!cell.alignment?.wrapText || (box && box.bottom > box.top)) continue;
      const shown = shownValue(cell);
      if (!shown) continue;
      const size = (cell.font?.size ?? 11) * scale;
      const font = cell.font?.bold ? fonts.bold : fonts.regular;
      const width = (colX.get((box?.right ?? col) + 1)! - colX.get(col)!) - PAD * 2;
      const lines = wrap(shown.text, width, (value) => widthOf(value, font, fonts.symbols, size)).length;
      height = Math.max(height, lines * size * 1.18 + PAD);
    }
    heights.set(r, height);
  }

  // Pages: rows go down the page until the next one does not fit.
  const pages: { page: PDFPage; rows: number[]; y: Map<number, number> }[] = [];
  let current: (typeof pages)[number] | null = null;
  let y = 0;
  for (let r = range.top; r <= range.bottom; r++) {
    const height = heights.get(r)!;
    if (!current || y - height < margins.bottom) {
      current = { page: doc.addPage([pageW, pageH]), rows: [], y: new Map() };
      pages.push(current);
      y = pageH - margins.top;
    }
    current.rows.push(r);
    current.y.set(r, y);
    y -= height;
  }

  for (const { page, rows, y: rowTop } of pages) {
    const bottomOf = (r: number) => rowTop.get(r)! - heights.get(r)!;
    const last = rows[rows.length - 1];
    // Fills, then text, then borders on top, like Excel.
    for (const r of rows) {
      for (const col of cols) {
        const key = `${r}:${col}`;
        if (hiddenCells.has(key)) continue;
        const box = masterOf.get(key) ?? { top: r, left: col, bottom: r, right: col };
        const cell = sheet.getRow(r).getCell(col);
        const left = colX.get(col)!;
        const right = colX.get(Math.min(box.right, range.right) + 1)!;
        const top = rowTop.get(r)!;
        const bottom = bottomOf(Math.min(box.bottom, last));
        const fill = fillOf(cell, theme);
        if (fill) page.drawRectangle({ x: left, y: bottom, width: right - left, height: top - bottom, color: rgb(...fill) });
        drawText(page, cell, { left, right, top, bottom }, scale, fonts, theme, () => {
          // Text that is not wrapped runs on into empty cells to its right, as in Excel.
          let edge = right;
          for (let next = box.right + 1; next <= range.right; next++) {
            if (hiddenCells.has(`${r}:${next}`) || masterOf.has(`${r}:${next}`) || shownValue(sheet.getRow(r).getCell(next))) break;
            edge = colX.get(next + 1)!;
          }
          return edge;
        });
      }
    }
    for (const r of rows) {
      for (const col of cols) {
        const border = sheet.getRow(r).getCell(col).border;
        if (!border) continue;
        const left = colX.get(col)!;
        const right = colX.get(col + 1)!;
        const top = rowTop.get(r)!;
        const bottom = bottomOf(r);
        const inside = (dr: number, dc: number) => {
          const box = merges.find((m) => r >= m.top && r <= m.bottom && col >= m.left && col <= m.right);
          return box ? r + dr >= box.top && r + dr <= box.bottom && col + dc >= box.left && col + dc <= box.right : false;
        };
        const edges: [keyof ExcelJS.Borders, number, number, number, number, number, number][] = [
          ["top", left, top, right, top, -1, 0], ["bottom", left, bottom, right, bottom, 1, 0],
          ["left", left, top, left, bottom, 0, -1], ["right", right, top, right, bottom, 0, 1],
        ];
        for (const [side, x1, y1, x2, y2, dr, dc] of edges) {
          const edge = border[side] as Partial<ExcelJS.Border> | undefined;
          if (!edge?.style || inside(dr, dc)) continue;
          const thickness = edge.style === "thick" ? 1.5 : edge.style.startsWith("medium") ? 1 : edge.style === "hair" ? 0.25 : 0.5;
          const dash = /dash|dot/i.test(edge.style) ? [2, 1.5] : undefined;
          const color = colorOf(edge.color, theme) ?? [0, 0, 0];
          page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness, color: rgb(...color), dashArray: dash });
        }
      }
    }
  }

  await drawImages(doc, workbook, sheet, pages, colX, scale);
  return doc.save();
}

function drawText(
  page: PDFPage, cell: ExcelJS.Cell, rect: { left: number; right: number; top: number; bottom: number },
  scale: number, fonts: Fonts, theme: string[], spillEdge: () => number,
) {
  const shown = shownValue(cell);
  if (!shown) return;
  const size = (cell.font?.size ?? 11) * scale;
  const font = cell.font?.bold ? fonts.bold : fonts.regular;
  const color = colorOf(cell.font?.color, theme) ?? ([0, 0, 0] as Rgb);
  const numeric = typeof cell.value === "number" || (typeof cell.value === "object" && cell.value !== null && "result" in cell.value && typeof (cell.value as { result?: unknown }).result === "number");
  const horizontal = cell.alignment?.horizontal ?? (numeric ? "right" : "left");
  const measure = (value: string) => widthOf(value, font, fonts.symbols, size);
  const width = rect.right - rect.left - PAD * 2;
  const lines = cell.alignment?.wrapText && !numeric ? wrap(shown.text, width, measure) : [shown.text];
  const lineHeight = size * 1.18;
  const block = lines.length * lineHeight;
  const vertical = cell.alignment?.vertical ?? "bottom";
  const firstBaseline = vertical === "top" ? rect.top - PAD - size * 0.9
    : vertical === "middle" ? (rect.top + rect.bottom) / 2 + block / 2 - size * 0.9
    : rect.bottom + size * 0.22 + (lines.length - 1) * lineHeight;
  const write = (text: string, xPos: number, yPos: number) => {
    let cursor = xPos;
    for (const run of runs(text, font, fonts.symbols)) {
      page.drawText(run.text, { x: cursor, y: yPos, size, font: run.font, color: rgb(...color) });
      cursor += run.font.widthOfTextAtSize(run.text, size);
    }
  };
  if (shown.sign) write(shown.sign, rect.left + PAD, firstBaseline);
  lines.forEach((line, i) => {
    let text = line;
    const room = horizontal === "left" && !cell.alignment?.wrapText ? spillEdge() - rect.left - PAD * 2 : width;
    while (text.length > 1 && measure(text) > room + 0.5) text = text.slice(0, -1);
    const w = measure(text);
    const xPos = horizontal === "right" ? rect.right - PAD - w
      : horizontal === "center" || horizontal === "centerContinuous" ? (rect.left + rect.right - w) / 2
      : rect.left + PAD + (cell.alignment?.indent ?? 0) * 6 * scale;
    write(text, xPos, firstBaseline - i * lineHeight);
  });
}

async function drawImages(
  doc: PDFDocument, workbook: ExcelJS.Workbook, sheet: ExcelJS.Worksheet,
  pages: { page: PDFPage; rows: number[]; y: Map<number, number> }[],
  colX: Map<number, number>, scale: number,
) {
  for (const image of sheet.getImages()) {
    const media = workbook.getImage(Number(image.imageId)) as { buffer?: Buffer; extension?: string };
    if (!media?.buffer) continue;
    const tl = image.range.tl as unknown as { nativeCol: number; nativeColOff: number; nativeRow: number; nativeRowOff: number };
    const row = tl.nativeRow + 1;
    const col = tl.nativeCol + 1;
    const target = pages.find((p) => p.y.has(row));
    if (!target || !colX.has(col)) continue;
    const embedded = media.extension === "png" ? await doc.embedPng(Uint8Array.from(media.buffer)) : await doc.embedJpg(Uint8Array.from(media.buffer));
    const ext = (image.range as unknown as { ext?: { width: number; height: number } }).ext;
    const br = image.range.br as unknown as { nativeCol: number; nativeColOff: number; nativeRow: number; nativeRowOff: number } | undefined;
    const left = colX.get(col)! + (tl.nativeColOff / EMU_PER_PT) * scale;
    const top = target.y.get(row)! - (tl.nativeRowOff / EMU_PER_PT) * scale;
    let width = ext ? ext.width * 0.75 * scale : 0;
    let height = ext ? ext.height * 0.75 * scale : 0;
    if (!ext && br && colX.has(br.nativeCol + 1) && target.y.has(br.nativeRow + 1)) {
      width = colX.get(br.nativeCol + 1)! + (br.nativeColOff / EMU_PER_PT) * scale - left;
      height = top - (target.y.get(br.nativeRow + 1)! - (br.nativeRowOff / EMU_PER_PT) * scale);
    }
    if (width <= 0 || height <= 0) continue;
    target.page.drawImage(embedded, { x: left, y: top - height, width, height });
  }
}
