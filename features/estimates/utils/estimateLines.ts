import type { BadgeTone } from "@/components/app/StatusBadge";
import { lineTotalCents, parsePesoToCents, parseQuantityToHundredths, sumCents, toCents } from "@/lib/money";
import type { BoqItemWithLines, CostCategory, EstimateStatus } from "@/types/app";

export const ESTIMATE_STATUS: Record<EstimateStatus, { label: string; tone: BadgeTone }> = {
  draft: { label: "Draft", tone: "neutral" },
  submitted: { label: "Waiting for CEO", tone: "warning" },
  approved: { label: "Approved baseline", tone: "success" },
  returned: { label: "Returned", tone: "danger" },
  superseded: { label: "Superseded", tone: "muted" },
  voided: { label: "Discarded", tone: "muted" },
};

export const COST_CATEGORIES: { value: CostCategory; label: string }[] = [
  { value: "materials", label: "Materials" },
  { value: "labor", label: "Labor" },
  { value: "equipment", label: "Equipment" },
  { value: "subcontract", label: "Subcontract (quote)" },
  { value: "permits", label: "Permits" },
  { value: "services", label: "Services" },
  { value: "utilities", label: "Utilities" },
  { value: "transportation", label: "Transportation" },
  { value: "miscellaneous", label: "Miscellaneous" },
];

export function categoryLabel(value: CostCategory) {
  return COST_CATEGORIES.find((category) => category.value === value)?.label ?? value;
}

/** Editable detailed line; numbers stay as typed text until saved. */
export type DraftLine = {
  key: string;
  description: string;
  category: CostCategory;
  unit: string;
  quantity: string;
  unitCost: string;
  catalogItemId: string | null;
  subcontractorName: string;
  quoteRef: string;
  notes: string;
  /** Area inside the BOQ item, e.g. "Comfort rooms" (D-055). Empty = no location. */
  location: string;
};

/** Editable BOQ item (scope of work) with its detailed lines. */
export type DraftBoqItem = {
  key: string;
  itemNo: string;
  scope: string;
  quantity: string;
  unit: string;
  notes: string;
  lines: DraftLine[];
};

let counter = 0;
export function newKey(prefix: string) {
  counter += 1;
  return `${prefix}-${Date.now()}-${counter}`;
}

const ROMAN: [number, string][] = [
  [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"],
  [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
];

/** 1 -> "I", 9 -> "IX": BOQ items are numbered with Roman numerals by convention. */
export function toRoman(value: number) {
  let rest = value;
  return ROMAN.reduce((text, [amount, symbol]) => {
    while (rest >= amount) {
      text += symbol;
      rest -= amount;
    }
    return text;
  }, "");
}

export function blankLine(category: CostCategory = "materials", location = ""): DraftLine {
  return {
    key: newKey("line"), description: "", category, unit: category === "subcontract" ? "lot" : "",
    quantity: category === "subcontract" ? "1" : "", unitCost: "", catalogItemId: null,
    subcontractorName: "", quoteRef: "", notes: "", location,
  };
}

/** Lines grouped by location, in the order each location first appears (D-055). */
export function groupByLocation<T extends { location: string | null }>(lines: T[]) {
  const groups = new Map<string, T[]>();
  for (const line of lines) {
    const location = line.location?.trim() ?? "";
    groups.set(location, [...(groups.get(location) ?? []), line]);
  }
  return [...groups.entries()].map(([location, items]) => ({ location, lines: items }));
}

/** Locations already used anywhere in the estimate, for the picker's suggestions. */
export function usedLocations(boq: DraftBoqItem[]) {
  return [...new Set(boq.flatMap((item) => item.lines.map((line) => line.location.trim()).filter(Boolean)))];
}

export function blankBoqItem(position: number): DraftBoqItem {
  return { key: newKey("boq"), itemNo: toRoman(position), scope: "", quantity: "1", unit: "lot", notes: "", lines: [] };
}

export function draftFromBoq(boq: BoqItemWithLines[]): DraftBoqItem[] {
  return boq.map((item) => ({
    key: newKey("boq"),
    itemNo: item.item_no,
    scope: item.scope,
    quantity: String(Number(item.quantity)),
    unit: item.unit,
    notes: item.notes ?? "",
    lines: item.lines.map((line) => ({
      key: newKey("line"),
      description: line.description,
      category: line.category,
      unit: line.unit,
      quantity: String(Number(line.quantity)),
      unitCost: Number(line.unit_cost).toFixed(2),
      catalogItemId: line.catalog_item_id,
      subcontractorName: line.subcontractor_name ?? "",
      quoteRef: line.quote_ref ?? "",
      notes: line.notes ?? "",
      location: line.location ?? "",
    })),
  }));
}

/** Line total in cents, or null while quantity/cost text is incomplete. */
export function draftLineCents(line: DraftLine): number | null {
  const quantity = parseQuantityToHundredths(line.quantity);
  const cost = parsePesoToCents(line.unitCost);
  if (quantity === null || cost === null) return null;
  return lineTotalCents(quantity, cost);
}

export function draftBoqCents(item: DraftBoqItem) {
  return sumCents(item.lines.map((line) => draftLineCents(line) ?? 0));
}

export function draftTotalCents(boq: DraftBoqItem[]) {
  return sumCents(boq.map(draftBoqCents));
}

/** Displayed BOQ unit cost = item total ÷ item quantity (the total is what counts). */
export function boqUnitCostCents(totalCents: number, quantity: number | string | null) {
  const hundredths = parseQuantityToHundredths(String(quantity ?? ""));
  if (!hundredths) return null;
  return Math.round((totalCents * 100) / hundredths);
}

export function storedBoqCents(item: BoqItemWithLines) {
  return sumCents(item.lines.map((line) => toCents(line.line_total)));
}
