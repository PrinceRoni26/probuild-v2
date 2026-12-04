import { toCents, type Cents } from "@/lib/money";
import type { BoqItemWithLines, CostCategory, ExpenseCategory, ExpenseWithAllocations } from "@/types/app";

/**
 * Plan vs actual for Accounting's expenses (D-045, D-048). Pure: no JSX, no I/O.
 * "Approved" counts in cost tracking; "waiting" is with the CEO and not counted yet.
 */

/** Estimate lines whose planned amount belongs to each expense kind (the cards on Project expenses). */
export const KIND_LINE_CATEGORIES: Record<"labor" | "subcontractor" | "equipment" | "permits_misc", readonly CostCategory[]> = {
  labor: ["labor"],
  subcontractor: ["subcontract"],
  equipment: ["equipment", "transportation"],
  permits_misc: ["permits", "miscellaneous", "services", "utilities"],
};

export type PlanNumbers = { plannedCents: Cents; approvedCents: Cents; waitingCents: Cents };

const counts = (expense: ExpenseWithAllocations, skipId?: string) =>
  expense.id !== skipId && (expense.status === "approved" || expense.status === "submitted");

/** One estimate line: planned, approved so far, and waiting for the CEO (optionally leaving one expense out). */
export function linePlan(boq: BoqItemWithLines[], expenses: ExpenseWithAllocations[], lineId: string, skipId?: string): PlanNumbers {
  const line = boq.flatMap((item) => item.lines).find((entry) => entry.id === lineId);
  const result: PlanNumbers = { plannedCents: toCents(line?.line_total ?? 0), approvedCents: 0, waitingCents: 0 };
  for (const expense of expenses) {
    if (!counts(expense, skipId)) continue;
    for (const allocation of expense.allocations) {
      if (allocation.estimate_item_id !== lineId) continue;
      if (expense.status === "approved") result.approvedCents += toCents(allocation.amount);
      else result.waitingCents += toCents(allocation.amount);
    }
  }
  return result;
}

/** Cards on Project expenses: per kind, approved and waiting amounts against the planned lines. */
export function kindPlans(boq: BoqItemWithLines[], expenses: ExpenseWithAllocations[]) {
  const lines = boq.flatMap((item) => item.lines);
  return (Object.keys(KIND_LINE_CATEGORIES) as (keyof typeof KIND_LINE_CATEGORIES)[]).map((kind) => {
    const plannedCents = lines
      .filter((line) => KIND_LINE_CATEGORIES[kind].includes(line.category))
      .reduce((sum, line) => sum + toCents(line.line_total), 0);
    let approvedCents = 0;
    let waitingCents = 0;
    for (const expense of expenses) {
      if (expense.category !== kind) continue;
      if (expense.status === "approved") approvedCents += toCents(expense.amount);
      else if (expense.status === "submitted") waitingCents += toCents(expense.amount);
    }
    return { kind: kind as ExpenseCategory, plannedCents, approvedCents, waitingCents };
  });
}

/** Share of plan, 0–100+ (can pass 100 when over plan). */
export const pctOf = (part: Cents, whole: Cents) => (whole > 0 ? (part / whole) * 100 : 0);

/** Labor used more than this many points ahead of work done raises the warning (D-048). */
export const LABOR_AHEAD_POINTS = 10;

/** Labor-vs-work-done check for one labor line, counting the expense being decided. */
export function laborAhead(plan: PlanNumbers, thisCents: Cents, workDonePct: number | null) {
  const usedPct = pctOf(plan.approvedCents + thisCents, plan.plannedCents);
  const ahead = workDonePct !== null && plan.plannedCents > 0 && usedPct - workDonePct > LABOR_AHEAD_POINTS;
  return { usedPct, ahead };
}

/** Cost per worker for a labor entry, in cents (rounded once). */
export function perWorkerCents(amountCents: Cents, workers: number | null | undefined): Cents | null {
  return workers && workers > 0 ? Math.round(amountCents / workers) : null;
}
