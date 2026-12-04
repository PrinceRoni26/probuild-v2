import { toCents, type Cents } from "@/lib/money";
import type { ExpenseWithAllocations } from "@/types/app";
import type { LineLookup } from "@/features/accounting/utils/expenses";
import { laborAhead, perWorkerCents, type PlanNumbers } from "@/features/accounting/utils/plan";
import { shortPeriod } from "@/features/accounting/utils/display";

/**
 * What the CEO sees on a labor expense (image 10, D-048): workers, cost per worker, the
 * previous period, the labor line's plan if approved, and whether labor is running ahead
 * of work done. Pure.
 */
export type LaborDecision = {
  workers: number | null;
  perWorkerCents: Cents | null;
  previous: { label: string; amountCents: Cents; workers: number | null } | null;
  lineLabel: string;
  plan: PlanNumbers;
  thisCents: Cents;
  workDone: { percent: number; date: string } | null;
  usedPct: number;
  ahead: boolean;
};

export function laborDecision(
  expense: ExpenseWithAllocations,
  ctx: {
    lookup: LineLookup;
    /** Planned and already-approved amounts on one estimate line. */
    linePlan: (lineId: string) => { plannedCents: Cents; usedCents: Cents } | null;
    previous: ExpenseWithAllocations | null;
    workDone: { percent: number; date: string } | null;
  },
): LaborDecision | null {
  if (expense.category !== "labor") return null;
  const lines = expense.allocations.filter((allocation) => allocation.estimate_item_id);
  if (lines.length === 0) return null;
  const plan: PlanNumbers = { plannedCents: 0, approvedCents: 0, waitingCents: 0 };
  for (const allocation of lines) {
    const line = ctx.linePlan(allocation.estimate_item_id!);
    if (!line) continue;
    plan.plannedCents += line.plannedCents;
    plan.approvedCents += line.usedCents;
  }
  const thisCents = toCents(expense.amount);
  const check = laborAhead(plan, thisCents, ctx.workDone?.percent ?? null);
  return {
    workers: expense.worker_count,
    perWorkerCents: perWorkerCents(thisCents, expense.worker_count),
    previous: ctx.previous
      ? { label: shortPeriod(ctx.previous) ?? "", amountCents: toCents(ctx.previous.amount), workers: ctx.previous.worker_count }
      : null,
    lineLabel: lines.length === 1 ? ctx.lookup.lineLabel(lines[0].estimate_item_id!) ?? "Labor line" : `${lines.length} labor lines`,
    plan,
    thisCents,
    workDone: ctx.workDone,
    usedPct: check.usedPct,
    ahead: check.ahead,
  };
}
