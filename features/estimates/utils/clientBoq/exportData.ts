import { parseQuantityToHundredths } from "@/lib/money";
import type { VatMode } from "@/types/app";
import { computeQuotation } from "@/features/estimates/utils/quotation";
import type { ExportData } from "./types";

type SourceItem = {
  itemNo: string;
  scope: string;
  quantity: number | string;
  unit: string;
  directCents: number;
  lines: { description: string; quantity: number | string; unit: string }[];
};

/** a, b, … z, aa, ab … */
export function lineLetter(index: number): string {
  return (index >= 26 ? lineLetter(Math.floor(index / 26) - 1) : "") + String.fromCharCode(97 + (index % 26));
}

/**
 * Probuild's BOQ as printed in the client's format (D-150): each BOQ item with the quotation's
 * selling price (direct + CP + OCM, same as the BOQ PDF) and its lines numbered under it (3.1.a),
 * then our totals: total project cost, discount, VAT, grand total.
 */
export function clientExportData(
  boq: SourceItem[],
  quote: { pct1: number; pct2: number; pct3?: number; discountCents: number },
  vat: { mode: VatMode; rate: number },
): ExportData {
  const totals = computeQuotation(boq, quote, vat);
  const items = boq.map((item, i) => ({
    itemNo: item.itemNo,
    scope: item.scope,
    quantity: (parseQuantityToHundredths(String(item.quantity)) ?? 0) / 100,
    unit: item.unit,
    unitCents: totals.rows[i].unitCents,
    amountCents: totals.rows[i].amountCents,
    lines: item.lines.map((line, j) => ({
      itemNo: `${item.itemNo}.${lineLetter(j)}`,
      description: line.description,
      quantity: (parseQuantityToHundredths(String(line.quantity)) ?? 0) / 100,
      unit: line.unit,
    })),
  }));
  const rows: ExportData["totals"] = [{ label: "TOTAL PROJECT COST", cents: totals.projectCents, strong: false }];
  if (quote.discountCents > 0) rows.push({ label: "LESS: DISCOUNT", cents: -quote.discountCents, strong: false });
  if (totals.vatCents > 0) rows.push({ label: `VAT ${vat.rate}% (INCLUDED)`, cents: totals.vatCents, strong: false });
  rows.push({ label: totals.grandLabel, cents: totals.grandCents, strong: true });
  return { items, totals: rows };
}
