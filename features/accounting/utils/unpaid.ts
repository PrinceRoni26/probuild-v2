import { formatDate } from "@/lib/dates";
import type { BadgeTone } from "@/components/app/StatusBadge";
import type { Cents } from "@/lib/money";
import type { OrderWithDeliveries, PurchaseRequestRow, RequestWithOrders } from "@/types/app";
import { activePo, orderMoney, PAYMENT_TERMS_LABELS } from "@/features/purchasing/utils/purchaseStatus";
import { daysBetween } from "@/features/purchasing/utils/orderProgress";

/**
 * Unpaid POs (D-044, D-045): issued orders (PO uploaded or paid in part) with a balance.
 * Every PO already counts as a project expense; this view is about what is still owed.
 */

export type DueKind = "overdue" | "soon" | "later" | "on_delivery" | "none";
export type Due = { kind: DueKind; date: string | null; label: string; tone: BadgeTone };

export type UnpaidRow = {
  order: OrderWithDeliveries;
  request: Pick<PurchaseRequestRow, "id" | "item_name" | "unit" | "request_no">;
  projectId: string;
  poNumber: string | null;
  termsText: string;
  totalCents: Cents;
  paidCents: Cents;
  deliveredCents: Cents;
  unpaidCents: Cents;
  owedForDeliveredCents: Cents;
  due: Due;
};

export const SOON_DAYS = 7;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** When the balance is due. Credit/downpayment: the PO's balance due date. Pay before delivery: the PO date. */
export function dueFor(order: OrderWithDeliveries, today: string): Due {
  const po = activePo(order);
  const date = po?.balance_due_date ?? (po?.payment_terms === "pay_before_delivery" ? po.po_date : null);
  if (!date) {
    return po?.payment_terms === "cash_on_delivery"
      ? { kind: "on_delivery", date: null, label: "On delivery", tone: "muted" }
      : { kind: "none", date: null, label: "No due date", tone: "muted" };
  }
  const days = daysBetween(today, date);
  const short = formatDate(date).slice(0, 5);
  if (days < 0) return { kind: "overdue", date, label: `Overdue ${plural(-days, "day")} · ${short}`, tone: "danger" };
  if (days <= SOON_DAYS) return { kind: "soon", date, label: days === 0 ? `Due today · ${short}` : `${short} · in ${plural(days, "day")}`, tone: "warning" };
  return { kind: "later", date, label: `${short} · in ${plural(days, "day")}`, tone: "muted" };
}

export function termsText(order: OrderWithDeliveries) {
  const po = activePo(order);
  if (!po) return "No PO — paid directly";
  if (po.payment_terms === "credit" && po.credit_days) return `credit ${po.credit_days} days`;
  return PAYMENT_TERMS_LABELS[po.payment_terms].toLowerCase();
}

export function unpaidRows(requests: RequestWithOrders[], today: string): UnpaidRow[] {
  const rows: UnpaidRow[] = [];
  for (const request of requests) {
    for (const order of request.orders) {
      if (order.status !== "issued" && order.status !== "settled") continue;
      const money = orderMoney(order);
      if (money.unpaidCents <= 0) continue;
      rows.push({
        order,
        request: { id: request.id, item_name: request.item_name, unit: request.unit, request_no: request.request_no },
        projectId: request.project_id,
        poNumber: activePo(order)?.po_number ?? null,
        termsText: termsText(order),
        totalCents: money.totalCents,
        paidCents: money.paidCents,
        deliveredCents: money.deliveredCents,
        unpaidCents: money.unpaidCents,
        owedForDeliveredCents: money.owedForDeliveredCents,
        due: dueFor(order, today),
      });
    }
  }
  const rank: Record<DueKind, number> = { overdue: 0, soon: 1, on_delivery: 2, later: 3, none: 4 };
  return rows.sort((a, b) => rank[a.due.kind] - rank[b.due.kind] || (a.due.date ?? "").localeCompare(b.due.date ?? ""));
}

export type UnpaidFilter = "all" | "overdue" | "soon" | "delivered";

export const UNPAID_FILTERS: { key: UnpaidFilter; label: string }[] = [
  { key: "all", label: "All unpaid" },
  { key: "overdue", label: "Overdue" },
  { key: "soon", label: `Due in ${SOON_DAYS} days` },
  { key: "delivered", label: "Delivered, not fully paid" },
];

export function matchesFilter(row: UnpaidRow, filter: UnpaidFilter) {
  if (filter === "overdue") return row.due.kind === "overdue";
  if (filter === "soon") return row.due.kind === "soon";
  if (filter === "delivered") return row.owedForDeliveredCents > 0;
  return true;
}

export function unpaidTotals(rows: UnpaidRow[]) {
  const sum = (list: UnpaidRow[]) => list.reduce((total, row) => total + row.unpaidCents, 0);
  const overdue = rows.filter((row) => row.due.kind === "overdue");
  const soon = rows.filter((row) => row.due.kind === "soon");
  return {
    unpaidCents: sum(rows),
    count: rows.length,
    projects: new Set(rows.map((row) => row.projectId)).size,
    overdueCents: sum(overdue),
    overdueCount: overdue.length,
    soonCents: sum(soon),
    soonCount: soon.length,
    owedForDeliveredCents: rows.reduce((total, row) => total + row.owedForDeliveredCents, 0),
  };
}

/** "PO-311 · Portland cement" (PO number when uploaded, else the order number). */
export function rowTitle(row: UnpaidRow) {
  return `${row.poNumber ?? `Order #${row.order.order_no}`} · ${row.request.item_name}`;
}
