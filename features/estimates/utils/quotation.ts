import { parsePesoToCents, parseQuantityToHundredths, sumCents, toCents } from "@/lib/money";
import type { VatMode } from "@/types/app";

/** Terms from the VACK Phase 2 quotation; each estimate starts with these and may edit them (D-059). */
export const DEFAULT_TERMS = [
  "Payment Terms: 40% DP; progress billing and 10% during complete test, commissioning and turn over.",
  "Price validity: 90 days",
  "All check payments payable to PRODISENYO BUILDERS CORPORATION.",
  "Work Duration: On or before 60 days from start of work",
  "Contract will be provided before the start of work.",
].join("\n");

/** Company block of the quotation, as in the VACK Phase 2 workbook. */
export const COMPANY = {
  name: "PRODISENYO BUILDERS CORPORATION",
  shortName: "Prodisenyo Builders Corporation",
  address: "Blk 2 Lot 12, Golden Glow North, Upper Carmen Cagayan de Oro City",
  phone: "09152229941",
  email: "prodisenyo@gmail.com",
};
export const CHECKED_BY = { name: "ENGR. RUEL T. DUMAGUIT", title: "General Manager" };

/** Quotation details as typed in the editor (text until saved). */
export type DraftQuote = {
  indirect1Label: string;
  indirect1Pct: string;
  indirect2Label: string;
  indirect2Pct: string;
  /** Third line, e.g. 2% VAT. Off by default, like the Excel (its formula multiplies it by 0). */
  indirect3Label: string;
  indirect3Pct: string;
  indirect3Applied: boolean;
  discount: string;
  exclusions: string;
  terms: string;
  /** VAT, per estimate (D-130). */
  vatMode: VatMode;
  vatRate: string;
};

type StoredQuote = {
  indirect1_label: string; indirect1_pct: number | string; indirect2_label: string; indirect2_pct: number | string;
  indirect3_label: string; indirect3_pct: number | string; indirect3_applied: boolean;
  discount: number | string; exclusions: string | null; terms: string | null;
};

export function draftQuote(source: (StoredQuote & Partial<StoredVat>) | null): DraftQuote {
  return {
    indirect1Label: source?.indirect1_label ?? "CP",
    indirect1Pct: String(Number(source?.indirect1_pct ?? 10)),
    indirect2Label: source?.indirect2_label ?? "OCM",
    indirect2Pct: String(Number(source?.indirect2_pct ?? 10)),
    indirect3Label: source?.indirect3_label ?? "VAT",
    indirect3Pct: String(Number(source?.indirect3_pct ?? 2)),
    indirect3Applied: source?.indirect3_applied ?? false,
    discount: Number(source?.discount ?? 0) ? Number(source?.discount).toFixed(2) : "",
    exclusions: source?.exclusions ?? "",
    terms: source?.terms ?? DEFAULT_TERMS,
    vatMode: source?.vat_mode ?? "exclusive",
    vatRate: String(Number(source?.vat_rate ?? 12)),
  };
}

export function parsePct(text: string) {
  const value = Number(String(text).trim() || "0");
  return Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
}

/** Non-empty lines of a multi-line text (exclusions, terms). */
export const textLines = (text: string | null | undefined) =>
  (text ?? "").split("\n").map((line) => line.trim().replace(/^\d+[.)]\s*/, "")).filter(Boolean);

/**
 * One BOQ item like the Excel's DE tab (D-061): total direct cost (A+B+C), each indirect line
 * (e.g. 10% CP, 10% OCM) rounded on its own, and the total cost of the item.
 */
export function itemCost(directCents: number, quote: { pct1: number; pct2: number; pct3?: number }) {
  const cp = Math.round((directCents * quote.pct1) / 100);
  const ocm = Math.round((directCents * quote.pct2) / 100);
  const vat = Math.round((directCents * (quote.pct3 ?? 0)) / 100);
  const indirectCents = cp + ocm + vat;
  return { directCents, indirect1Cents: cp, indirect2Cents: ocm, indirect3Cents: vat, indirectCents, totalCents: directCents + indirectCents };
}

export type QuoteRow = { itemNo: string; scope: string; quantity: number; unit: string; amountCents: number; unitCents: number | null };

/**
 * BOQ quotation numbers (D-059), like the VACK BOQ tab: each item's amount is its direct cost
 * plus the indirect cost %; its unit cost is that amount ÷ quantity. Rounded once per item.
 */
export function computeQuotation(
  items: { itemNo: string; scope: string; quantity: number | string; unit: string; directCents: number }[],
  quote: { pct1: number; pct2: number; pct3?: number; discountCents: number },
  vat: { mode: VatMode; rate: number },
) {
  const rows: QuoteRow[] = items.map((item) => {
    const amountCents = itemCost(item.directCents, quote).totalCents;
    const hundredths = parseQuantityToHundredths(String(item.quantity));
    return {
      itemNo: item.itemNo, scope: item.scope, quantity: Number(item.quantity), unit: item.unit, amountCents,
      unitCents: hundredths ? Math.round((amountCents * 100) / hundredths) : null,
    };
  });
  const directCents = sumCents(items.map((item) => item.directCents));
  const projectCents = sumCents(rows.map((row) => row.amountCents));
  const grandCents = Math.max(0, projectCents - quote.discountCents);
  // Inclusive prices already contain VAT: show the VAT part. Exclusive: VAT is on top, not shown.
  const vatCents = vat.mode === "inclusive" && vat.rate > 0 ? Math.round(grandCents - grandCents / (1 + vat.rate / 100)) : 0;
  const grandLabel = vat.mode === "exclusive" ? "GRAND TOTAL (VAT EXCLUSIVE)" : vat.mode === "inclusive" ? "GRAND TOTAL (VAT INCLUSIVE)" : "GRAND TOTAL";
  return { rows, directCents, indirectCents: projectCents - directCents, projectCents, grandCents, vatCents, grandLabel };
}

/** Parsed quote numbers from the editor, or null while a value is invalid. */
export function parseDraftQuote(quote: DraftQuote) {
  const pct1 = parsePct(quote.indirect1Pct);
  const pct2 = parsePct(quote.indirect2Pct);
  const pct3Typed = parsePct(quote.indirect3Pct);
  const discountCents = quote.discount.trim() ? parsePesoToCents(quote.discount) : 0;
  const vatRate = quote.vatMode === "none" ? 0 : parsePct(quote.vatRate);
  if (pct1 === null || pct2 === null || pct3Typed === null || discountCents === null || vatRate === null) return null;
  // pct3 is what is added (0 while the third line is off); pct3Typed is what is shown.
  return { pct1, pct2, pct3: quote.indirect3Applied ? pct3Typed : 0, pct3Typed, discountCents, vat: { mode: quote.vatMode, rate: vatRate } };
}

export const storedQuoteNumbers = (source: StoredQuote) => ({
  pct1: Number(source.indirect1_pct), pct2: Number(source.indirect2_pct),
  pct3: source.indirect3_applied ? Number(source.indirect3_pct) : 0, discountCents: toCents(source.discount),
});

/**
 * The CEO's three numbers for a saved estimate (D-082): contract price (quotation grand total, what
 * the client pays), cost budget (direct cost: materials, labor, equipment; cost tracking uses it)
 * and margin (CP + OCM (+ VAT) − discount).
 */
export function estimateMoney(
  estimate: StoredQuote & StoredVat & { boq: { item_no: string; scope: string; quantity: number | string; unit: string; lines: { line_total: number | string }[] }[] },
) {
  const vat = estimateVat(estimate);
  const numbers = storedQuoteNumbers(estimate);
  const totals = computeQuotation(
    estimate.boq.map((item) => ({
      itemNo: item.item_no, scope: item.scope, quantity: item.quantity, unit: item.unit,
      directCents: sumCents(item.lines.map((line) => toCents(line.line_total))),
    })),
    numbers, vat,
  );
  const marginCents = totals.grandCents - totals.directCents;
  return {
    ...totals,
    numbers,
    discountCents: numbers.discountCents,
    contractCents: totals.grandCents,
    costBudgetCents: totals.directCents,
    marginCents,
    marginPct: totals.grandCents ? Math.round((marginCents / totals.grandCents) * 1000) / 10 : 0,
    labels: [estimate.indirect1_label, estimate.indirect2_label, ...(estimate.indirect3_applied ? [estimate.indirect3_label] : [])].join(" + "),
  };
}

type StoredVat = { vat_mode: VatMode; vat_rate: number | string };

/** VAT is chosen per estimate in "Edit pricing" (D-130). */
export const estimateVat = (estimate: StoredVat) => ({ mode: estimate.vat_mode, rate: Number(estimate.vat_rate) });

/** "VAT exclusive", "VAT 12% included" or "No VAT". */
export const vatText = (vat: { mode: VatMode; rate: number }) =>
  vat.mode === "exclusive" ? "VAT exclusive" : vat.mode === "inclusive" ? `VAT ${vat.rate}% included` : "No VAT";

export type EstimateMoney = ReturnType<typeof estimateMoney>;
