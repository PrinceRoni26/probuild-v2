import type { BadgeTone } from "@/components/app/StatusBadge";
import { formatDate } from "@/lib/dates";
import { formatPeso, formatQuantity, type Cents } from "@/lib/money";
import type { OrderWithDeliveries } from "@/types/app";
import {
  activePo, deliveredQuantity, isDeliveryDone, orderMoney, outstandingOnOrder,
} from "@/features/purchasing/utils/purchaseStatus";

/**
 * Order view (D-044): delivery and payment run side by side, in any order.
 * Everything here is computed from deliveries and payments; nothing is stored as a status.
 */

export type Chip = { label: string; tone: BadgeTone };

const DAY = 86_400_000;
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / DAY);

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** When the unpaid balance is due: from the PO's terms (credit / downpayment). */
export function balanceDue(order: OrderWithDeliveries) {
  return activePo(order)?.balance_due_date ?? null;
}

export function dueText(due: string, today: string) {
  const days = daysBetween(today, due);
  if (days < 0) return `${plural(-days, "day")} overdue`;
  if (days === 0) return "due today";
  return plural(days, "day");
}

/** Status chips: PO, delivery progress, payment progress. `showMoney` is false for engineers. */
export function orderChips(order: OrderWithDeliveries, showMoney: boolean): Chip[] {
  if (!["approved", "issued", "settled"].includes(order.status)) return [];
  const chips: Chip[] = [];
  if (order.po_issued_at) chips.push({ label: "PO issued", tone: "info" });
  else if (order.status === "approved") chips.push({ label: "Waiting for PO", tone: "muted" });
  else chips.push({ label: "No PO — paid directly", tone: "neutral" });

  const delivered = deliveredQuantity(order);
  if (order.closed_short) chips.push({ label: "Closed short", tone: "neutral" });
  else if (isDeliveryDone(order)) chips.push({ label: "Delivered", tone: "success" });
  else if (delivered > 0) chips.push({ label: "Partly delivered", tone: "info" });
  else if (order.status !== "approved") chips.push({ label: "Not delivered yet", tone: "muted" });

  if (showMoney) {
    const money = orderMoney(order);
    const due = balanceDue(order);
    if (money.unpaidCents === 0) chips.push({ label: "Fully paid", tone: "success" });
    else if (money.paidCents > 0) {
      chips.push({ label: `Partly paid${due ? ` · balance due ${formatDate(due).slice(0, 5)}` : ""}`, tone: "warning" });
    } else chips.push({ label: due ? `Not paid · due ${formatDate(due).slice(0, 5)}` : "Not paid", tone: "warning" });
  }
  if (order.status === "settled" && showMoney) chips.push({ label: "Settled", tone: "success" });
  return chips;
}

/** "₱X owed for goods already delivered", when delivered value is more than paid. */
export function owedWarning(order: OrderWithDeliveries, unit: string, today: string) {
  const money = orderMoney(order);
  if (money.owedForDeliveredCents <= 0) return null;
  const due = balanceDue(order);
  const delivered = deliveredQuantity(order);
  return {
    headline: `${formatPeso(money.owedForDeliveredCents)} owed for goods already delivered.`,
    detail: [
      `${formatQuantity(delivered)} ${unit} (${formatPeso(money.deliveredCents)}) arrived; ${formatPeso(money.paidCents)} paid so far.`,
      `Remaining balance ${formatPeso(money.unpaidCents)}${due ? ` is due ${formatDate(due)} (${dueText(due, today)})` : " has no due date on the PO"}.`,
    ].join(" "),
  };
}

/** Delivery card numbers. */
export function deliverySummary(order: OrderWithDeliveries, neededBy: string, today: string) {
  const delivered = deliveredQuantity(order);
  const outstanding = Math.max(0, outstandingOnOrder(order));
  const ordered = Number(order.quantity);
  const late = !isDeliveryDone(order) && outstanding > 0 ? daysBetween(neededBy, today) : 0;
  return {
    delivered,
    ordered,
    outstanding,
    pct: ordered > 0 ? Math.min(100, (delivered / ordered) * 100) : 0,
    lateText: late > 0 ? `${plural(late, "day")} late` : null,
  };
}

/** Payment card numbers. The marker shows the value of what was delivered. */
export function paymentSummary(order: OrderWithDeliveries) {
  const money = orderMoney(order);
  const pct = (cents: Cents) => (money.totalCents > 0 ? Math.min(100, (cents / money.totalCents) * 100) : 0);
  return { ...money, paidPct: pct(money.paidCents), deliveredPct: pct(money.deliveredCents) };
}
