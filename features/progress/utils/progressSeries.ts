import { toCents, type Cents } from "@/lib/money";
import { BUSINESS_TIME_ZONE } from "@/lib/dates";
import type { ExpenseWithAllocations, OrderWithDeliveries, ProgressUpdateRow, RequestWithOrders } from "@/types/app";

export type SeriesPoint = { date: string; done: number; spent: number | null };

type CostEvent = { date: string; cents: Cents };

const manilaDate = (timestamp: string) => new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TIME_ZONE }).format(new Date(timestamp));

/**
 * When an order started to count as spent: the earliest of its PO date, payment dates, delivery
 * dates and the moment the PO was recorded. Engineers can't see POs or payments (D-044), so for
 * them the first delivery or the recorded time stands in.
 */
export function orderSpentDate(order: OrderWithDeliveries) {
  const dates = [
    ...order.pos.filter((po) => !po.replaced_at).map((po) => po.po_date),
    ...order.payments.filter((payment) => !payment.voided_at).map((payment) => payment.paid_on),
    ...order.deliveries.map((delivery) => delivery.delivery_date),
    ...(order.po_issued_at ? [manilaDate(order.po_issued_at)] : []),
  ];
  return dates.length ? dates.sort()[0] : null;
}

/**
 * Money spent, dated — the same "actual" rule as Cost tracking (D-046): an order counts in full
 * once it has a PO or a payment, and an expense counts once the CEO approves it. Expenses are
 * empty for roles that may not see them, so engineers see purchases only.
 */
function costEvents(purchases: RequestWithOrders[], expenses: ExpenseWithAllocations[]): CostEvent[] {
  const events: CostEvent[] = [];
  for (const request of purchases) {
    if (request.status === "cancelled") continue;
    for (const order of request.orders) {
      if (order.status !== "issued" && order.status !== "settled") continue;
      const date = orderSpentDate(order);
      if (date) events.push({ date, cents: toCents(order.total_price) });
    }
  }
  for (const expense of expenses) {
    if (expense.status !== "approved") continue;
    const cents = expense.allocations.reduce((sum, allocation) => sum + toCents(allocation.amount), 0);
    events.push({ date: expense.period_end ?? expense.expense_date, cents });
  }
  return events;
}

const share = (cents: Cents, baselineCents: Cents) => Math.round((cents / baselineCents) * 1000) / 10;

/**
 * One point per live progress update (oldest first): reported work done, and money spent up to
 * that date as a share of the cost budget (the approved estimate).
 */
export function progressSeries(
  updates: ProgressUpdateRow[], purchases: RequestWithOrders[], expenses: ExpenseWithAllocations[], baselineCents: Cents,
): SeriesPoint[] {
  const events = costEvents(purchases, expenses);
  return updates
    .filter((update) => !update.voided_at)
    .sort((a, b) => a.progress_date.localeCompare(b.progress_date) || a.created_at.localeCompare(b.created_at))
    .map((update) => ({
      date: update.progress_date,
      done: Number(update.overall_percent),
      spent: baselineCents > 0
        ? share(events.filter((event) => event.date <= update.progress_date).reduce((sum, event) => sum + event.cents, 0), baselineCents)
        : null,
    }));
}

/** Money spent to date as a share of the cost budget (matches Cost tracking's "Actual"). */
export function currentSpentPct(purchases: RequestWithOrders[], expenses: ExpenseWithAllocations[], baselineCents: Cents) {
  if (baselineCents <= 0) return null;
  return share(costEvents(purchases, expenses).reduce((sum, event) => sum + event.cents, 0), baselineCents);
}

/** Change from the previous live update, in percentage points. */
export function pointsChange(updates: ProgressUpdateRow[], update: ProgressUpdateRow) {
  const live = updates.filter((entry) => !entry.voided_at).sort((a, b) => a.progress_date.localeCompare(b.progress_date) || a.created_at.localeCompare(b.created_at));
  const index = live.findIndex((entry) => entry.id === update.id);
  if (index <= 0) return null;
  return Math.round((Number(update.overall_percent) - Number(live[index - 1].overall_percent)) * 10) / 10;
}

export type SpendStatus = { tone: "ok" | "warn" | "info"; text: string } | null;

/** One plain sentence for the top of the chart: is spending in step with the work? */
export function spendStatus(donePct: number | null, spentPct: number | null): SpendStatus {
  if (donePct === null || spentPct === null) return null;
  const gap = Math.round(spentPct - donePct);
  const spent = Math.round(spentPct);
  const done = Math.round(donePct);
  if (gap >= 10) return { tone: "warn", text: `Spending is ahead of the work: ${spent}% of the budget is spent, but only ${done}% of the work is done. Check what was bought early or went over the plan.` };
  if (gap >= 5) return { tone: "warn", text: `Spending is a little ahead of the work: ${spent}% of the budget spent, ${done}% of the work done.` };
  if (gap <= -10) return { tone: "info", text: `Work is ahead of spending: ${done}% of the work done, ${spent}% of the budget spent. Some costs may not be recorded yet.` };
  return { tone: "ok", text: `On track: ${spent}% of the budget spent for ${done}% of the work done.` };
}
