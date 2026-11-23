import { lineTotalCents, toCents, type Cents } from "@/lib/money";
import type { ProgressUpdateRow, RequestWithOrders } from "@/types/app";

export type SeriesPoint = { date: string; done: number; spent: number | null };

/** Delivered value per delivery date (each drop valued at its order's unit price). */
function deliveredByDate(purchases: RequestWithOrders[]) {
  return purchases
    .flatMap((request) => request.orders)
    .filter((order) => order.status !== "cancelled")
    .flatMap((order) =>
      order.deliveries.map((delivery) => ({
        date: delivery.delivery_date,
        cents: lineTotalCents(Math.round(Number(delivery.quantity) * 100), toCents(order.unit_price)),
      })),
    );
}

/**
 * One point per live progress update (oldest first): reported work done, and delivered cost
 * up to that date as a share of the approved estimate.
 */
export function progressSeries(updates: ProgressUpdateRow[], purchases: RequestWithOrders[], baselineCents: Cents): SeriesPoint[] {
  const deliveries = deliveredByDate(purchases);
  return updates
    .filter((update) => !update.voided_at)
    .sort((a, b) => a.progress_date.localeCompare(b.progress_date) || a.created_at.localeCompare(b.created_at))
    .map((update) => {
      const spentCents = deliveries.filter((entry) => entry.date <= update.progress_date).reduce((sum, entry) => sum + entry.cents, 0);
      return {
        date: update.progress_date,
        done: Number(update.overall_percent),
        spent: baselineCents > 0 ? Math.round((spentCents / baselineCents) * 1000) / 10 : null,
      };
    });
}

export function currentSpentPct(purchases: RequestWithOrders[], baselineCents: Cents) {
  if (baselineCents <= 0) return null;
  const cents = deliveredByDate(purchases).reduce((sum, entry) => sum + entry.cents, 0);
  return Math.round((cents / baselineCents) * 100);
}

/** Change from the previous live update, in percentage points. */
export function pointsChange(updates: ProgressUpdateRow[], update: ProgressUpdateRow) {
  const live = updates.filter((entry) => !entry.voided_at).sort((a, b) => a.progress_date.localeCompare(b.progress_date) || a.created_at.localeCompare(b.created_at));
  const index = live.findIndex((entry) => entry.id === update.id);
  if (index <= 0) return null;
  return Math.round((Number(update.overall_percent) - Number(live[index - 1].overall_percent)) * 10) / 10;
}
