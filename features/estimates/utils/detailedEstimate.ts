import { toCents, sumCents } from "@/lib/money";
import { itemCost } from "@/features/estimates/utils/quotation";
import type { BoqItemWithLines } from "@/types/app";

/** The DE sheet's sections (D-061): A, B and C always show, like the Excel; D only when used. */
const SECTIONS: { letter: string; title: string; match: (category: string) => boolean; always: boolean }[] = [
  { letter: "A", title: "MATERIAL COST", match: (category) => category === "materials", always: true },
  { letter: "B", title: "LABOR", match: (category) => category === "labor", always: true },
  { letter: "C", title: "EQUIPMENT", match: (category) => category === "equipment", always: true },
  { letter: "D", title: "OTHER COSTS", match: (category) => !["materials", "labor", "equipment"].includes(category), always: false },
];

export type DetailedLine = { description: string; quantity: number; unit: string; unitCents: number; amountCents: number };
/** Lines under one location heading (e.g. COMFORT ROOMS); `location` null = no heading. */
export type DetailedGroup = { location: string | null; lines: DetailedLine[] };
export type DetailedSection = { letter: string; title: string; groups: DetailedGroup[]; subtotalCents: number };
export type DetailedItem = {
  itemNo: string; scope: string; quantity: number; unit: string;
  sections: DetailedSection[];
  cost: ReturnType<typeof itemCost>;
  /** The item's total cost ÷ its quantity, as on the DE sheet's "Unit Cost". */
  unitCents: number | null;
};

/** A saved estimate's BOQ items laid out like the VACK DE sheet (D-134, D-148). */
export function detailedItems(boq: BoqItemWithLines[], quote: { pct1: number; pct2: number; pct3: number }): DetailedItem[] {
  return [...boq].sort((a, b) => a.sort_order - b.sort_order).map((item) => {
    const lines = [...item.lines].sort((a, b) => a.sort_order - b.sort_order);
    const sections = SECTIONS.map((section) => {
      const rows = lines.filter((line) => section.match(line.category));
      // Keep the lines' order, grouped under their location as they first appear.
      const groups: DetailedGroup[] = [];
      for (const line of rows) {
        const location = line.location?.trim() || null;
        let group = groups.find((each) => each.location === location);
        if (!group) { group = { location, lines: [] }; groups.push(group); }
        group.lines.push({
          description: line.description, quantity: Number(line.quantity), unit: line.unit,
          unitCents: toCents(line.unit_cost), amountCents: toCents(line.line_total),
        });
      }
      return {
        letter: section.letter, title: section.title, groups, always: section.always,
        subtotalCents: sumCents(rows.map((line) => toCents(line.line_total))),
      };
    }).filter((section) => section.always || section.groups.length > 0)
      .map((section): DetailedSection => ({ letter: section.letter, title: section.title, groups: section.groups, subtotalCents: section.subtotalCents }));
    const directCents = sumCents(sections.map((section) => section.subtotalCents));
    const cost = itemCost(directCents, quote);
    const quantity = Number(item.quantity);
    return {
      itemNo: item.item_no, scope: item.scope, quantity, unit: item.unit, sections, cost,
      unitCents: quantity > 0 ? Math.round(cost.totalCents / quantity) : null,
    };
  });
}
