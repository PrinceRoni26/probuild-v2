import { toCents, type Cents } from "@/lib/money";
import { orderSpentDate } from "@/features/progress/utils/progressSeries";
import type { ExpenseWithAllocations, RequestWithOrders } from "@/types/app";

export type WeekSpend = {
  /** Monday of the week, YYYY-MM-DD (Manila business dates). */
  start: string;
  end: string;
  ordersCents: Cents;
  expensesCents: Cents;
};

const DAY = 86_400_000;
const toTime = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const toIso = (time: number) => new Date(time).toISOString().slice(0, 10);

/**
 * Money spent per week over the last `weeks` weeks, across the given projects — the same "actual"
 * rule as Cost tracking (D-046, D-120): an order counts in full on its PO or first payment date,
 * an approved expense on its period end (or expense date). Split into orders (materials and other
 * purchases) and Accounting's expenses (labor, subcontractors, equipment, permits).
 */
export function spendByWeek(requests: RequestWithOrders[], expenses: ExpenseWithAllocations[], today: string, weeks = 12): WeekSpend[] {
  const todayTime = toTime(today);
  const monday = todayTime - ((new Date(todayTime).getUTCDay() + 6) % 7) * DAY;
  const firstStart = monday - (weeks - 1) * 7 * DAY;
  const rows: WeekSpend[] = Array.from({ length: weeks }, (_, index) => {
    const start = firstStart + index * 7 * DAY;
    return { start: toIso(start), end: toIso(start + 6 * DAY), ordersCents: 0, expensesCents: 0 };
  });
  const slot = (iso: string) => {
    const index = Math.floor((toTime(iso) - firstStart) / (7 * DAY));
    return index >= 0 && index < weeks ? rows[index] : null;
  };

  for (const request of requests) {
    if (request.status === "cancelled") continue;
    for (const order of request.orders) {
      if (order.status !== "issued" && order.status !== "settled") continue;
      const date = orderSpentDate(order);
      const row = date ? slot(date) : null;
      if (row) row.ordersCents += toCents(order.total_price);
    }
  }
  for (const expense of expenses) {
    if (expense.status !== "approved" || !expense.project_id) continue;
    const row = slot(expense.period_end ?? expense.expense_date);
    if (row) row.expensesCents += expense.allocations.reduce((sum, allocation) => sum + toCents(allocation.amount), 0);
  }
  return rows;
}
