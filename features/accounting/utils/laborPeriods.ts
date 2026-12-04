import type { ExpenseWithAllocations } from "@/types/app";

/**
 * "Labor not entered yet" (D-048). Payroll is weekly, but each project follows the cycle
 * Accounting already uses there: the next expected period starts the day after the last
 * entry ends and runs 7 days. It is missing once that period has ended with no entry.
 */

export function addDays(isoDate: string, days: number) {
  const date = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export type LaborGap =
  | { kind: "none_yet" }
  | { kind: "missing"; from: string; to: string; last: { from: string; to: string } }
  | { kind: "returned"; from: string; to: string; expenseNo: number };

/** Labor entries that hold a payroll period (voided ones don't). Newest period first. */
export function laborEntries(expenses: ExpenseWithAllocations[]) {
  return expenses
    .filter((expense) => expense.category === "labor" && expense.status !== "voided" && expense.period_end)
    .sort((a, b) => (b.period_end ?? "").localeCompare(a.period_end ?? ""));
}

/** What, if anything, Accounting still has to do for this project's labor. Null = up to date. */
export function laborGap(projectExpenses: ExpenseWithAllocations[], today: string): LaborGap | null {
  const entries = laborEntries(projectExpenses);
  const last = entries[0];
  if (!last?.period_start || !last.period_end) return { kind: "none_yet" };
  if (last.status === "returned") return { kind: "returned", from: last.period_start, to: last.period_end, expenseNo: last.expense_no };
  const from = addDays(last.period_end, 1);
  const to = addDays(last.period_end, 7);
  if (to >= today) return null;
  return { kind: "missing", from, to, last: { from: last.period_start, to: last.period_end } };
}

/** The labor period just before this one, for "previous week" on the CEO card. */
export function previousLabor(projectExpenses: ExpenseWithAllocations[], current: ExpenseWithAllocations) {
  return laborEntries(projectExpenses).find(
    (expense) => expense.id !== current.id && expense.status === "approved" && (expense.period_end ?? "") < (current.period_start ?? ""),
  ) ?? null;
}

/** Suggested period for a new labor entry: the week after the last one. */
export function suggestedPeriod(projectExpenses: ExpenseWithAllocations[]) {
  const last = laborEntries(projectExpenses)[0];
  if (!last?.period_end) return null;
  return { from: addDays(last.period_end, 1), to: addDays(last.period_end, 7) };
}
