import { toCents, sumCents } from "@/lib/money";
import { itemCost } from "@/features/estimates/utils/quotation";
import type { BoqItemWithLines } from "@/types/app";

/** The DE tab's sections (D-061): A. Material cost, B. Labor, C. Equipment, then anything else. */
const SECTIONS: { letter: string; title: string; match: (category: string) => boolean }[] = [
  { letter: "A", title: "Material cost", match: (category) => category === "materials" },
  { letter: "B", title: "Labor", match: (category) => category === "labor" },
  { letter: "C", title: "Equipment", match: (category) => category === "equipment" },
  { letter: "D", title: "Other costs", match: (category) => !["materials", "labor", "equipment"].includes(category) },
];

export type DetailedLine = { description: string; location: string | null; quantity: number; unit: string; unitCents: number; amountCents: number };
export type DetailedSection = { letter: string; title: string; lines: DetailedLine[]; subtotalCents: number };
export type DetailedItem = {
  itemNo: string; scope: string; quantity: number; unit: string;
  sections: DetailedSection[];
  cost: ReturnType<typeof itemCost>;
};

/** A saved estimate's BOQ items laid out for the detailed estimate PDF (D-134). */
export function detailedItems(
  boq: BoqItemWithLines[],
  quote: { pct1: number; pct2: number; pct3: number },
): DetailedItem[] {
  return [...boq].sort((a, b) => a.sort_order - b.sort_order).map((item) => {
    const lines = [...item.lines].sort((a, b) => a.sort_order - b.sort_order);
    const sections = SECTIONS.map((section) => {
      const rows = lines.filter((line) => section.match(line.category)).map((line): DetailedLine => ({
        description: line.description, location: line.location, quantity: Number(line.quantity), unit: line.unit,
        unitCents: toCents(line.unit_cost), amountCents: toCents(line.line_total),
      }));
      return { letter: section.letter, title: section.title, lines: rows, subtotalCents: sumCents(rows.map((row) => row.amountCents)) };
    }).filter((section) => section.lines.length > 0);
    const directCents = sumCents(sections.map((section) => section.subtotalCents));
    return {
      itemNo: item.item_no, scope: item.scope, quantity: Number(item.quantity), unit: item.unit,
      sections, cost: itemCost(directCents, quote),
    };
  });
}
