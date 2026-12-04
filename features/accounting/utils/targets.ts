import type { BoqItemWithLines, CostCategory, ExpenseCategory } from "@/types/app";

/** Which estimate lines an expense kind may be tied to (D-045). The RPC enforces the same rule. */
export const LINE_FITS: Partial<Record<ExpenseCategory, (category: CostCategory) => boolean>> = {
  labor: (category) => category === "labor",
  subcontractor: (category) => category === "subcontract",
  equipment: (category) => !["labor", "subcontract"].includes(category),
  permits_misc: (category) => !["labor", "subcontract"].includes(category),
};

const PREFERRED: Partial<Record<ExpenseCategory, CostCategory[]>> = {
  equipment: ["equipment", "transportation"],
  permits_misc: ["permits", "miscellaneous", "services", "utilities"],
};

/** "line:<estimate_item_id>" | "scope:<boq_item_id>" | "" */
export type TargetValue = string;

export function defaultTarget(boq: BoqItemWithLines[], category: ExpenseCategory): TargetValue {
  const fits = LINE_FITS[category];
  if (!fits) return "";
  const lines = boq.flatMap((item) => item.lines);
  const preferred = lines.find((line) => (PREFERRED[category] ?? []).includes(line.category)) ?? lines.find((line) => fits(line.category));
  if (preferred) return `line:${preferred.id}`;
  return category === "subcontractor" || !boq[0] ? "" : `scope:${boq[0].id}`;
}
