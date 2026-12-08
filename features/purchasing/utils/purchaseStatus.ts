import { canRunSite } from "@/lib/auth/routeAccess";
import type { BadgeTone } from "@/components/app/StatusBadge";
import type { AppRole } from "@/lib/auth/routeAccess";
import { formatQuantity, lineTotalCents, toCents, type Cents } from "@/lib/money";
import type {
  DeliveryCondition, OrderWithDeliveries, PaymentMethod, PoPaymentTerms, ProjectStatus, PurchaseOrderPoRow,
  PurchasePriority, PurchaseOrderStatus, PurchaseRequestStatus, RequestWithOrders,
} from "@/types/app";

export const REQUEST_STATUS: Record<PurchaseRequestStatus, { label: string; tone: BadgeTone }> = {
  submitted: { label: "Awaiting CEO", tone: "warning" },
  returned: { label: "Returned", tone: "danger" },
  approved: { label: "Approved — open", tone: "info" },
  completed: { label: "Completed", tone: "success" },
  closed: { label: "Closed", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "muted" },
};

/** Who asked: the engineer's name, or the foreman's name for no-login site requests (D-035). */
export function requesterLabel(
  request: { source: string; requester_name: string | null; requested_by: string | null },
  nameOf: (id: string | null) => string,
) {
  return request.source === "site" ? `${request.requester_name ?? "Foreman"} (foreman)` : nameOf(request.requested_by);
}

/** A returned request with no CEO reason was withdrawn by the site engineer (D-032). */
export function isWithdrawnRequest(request: { status: PurchaseRequestStatus; return_reason: string | null }) {
  return request.status === "returned" && !request.return_reason;
}

export function requestStatusMeta(request: { status: PurchaseRequestStatus; return_reason: string | null }) {
  return isWithdrawnRequest(request) ? { label: "Withdrawn — edit to resend", tone: "neutral" as BadgeTone } : REQUEST_STATUS[request.status];
}

export const ORDER_STATUS: Record<PurchaseOrderStatus, { label: string; tone: BadgeTone }> = {
  price_pending: { label: "Price awaiting CEO", tone: "warning" },
  price_returned: { label: "Price returned", tone: "danger" },
  approved: { label: "Approved — upload PO", tone: "info" },
  issued: { label: "PO issued", tone: "info" },
  settled: { label: "Settled", tone: "success" },
  cancelled: { label: "Cancelled", tone: "muted" },
};

export const APPROVAL_REASON_LABELS: Record<string, string> = {
  first_price: "this is the first price for this request",
  higher_price: "the price is higher than the last approved price",
  over_balance: "the quantity is more than the approved balance",
};

export const PRIORITY_LABELS: Record<PurchasePriority, string> = {
  low: "Low", medium: "Medium", high: "High", urgent: "Urgent",
};

export const CONDITION_LABELS: Record<DeliveryCondition, string> = {
  good: "Good condition",
  partly_damaged: "Some items damaged",
  damaged: "Damaged",
};

export const PAYMENT_TERMS_LABELS: Record<PoPaymentTerms, string> = {
  pay_before_delivery: "Pay before delivery",
  cash_on_delivery: "Cash on delivery",
  downpayment_credit: "Downpayment, balance on credit",
  credit: "Credit — pay within N days",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  check: "Check",
  bank_transfer: "Bank transfer",
  cash: "Cash",
};

const OPEN_ORDER: PurchaseOrderStatus[] = ["price_pending", "price_returned", "approved", "issued"];
/** No PO and no payment yet: the order can still be revised or cancelled. */
export const UNISSUED_ORDER: PurchaseOrderStatus[] = ["price_pending", "price_returned", "approved"];

/** Quantities in hundredths to avoid float drift. */
const h = (value: number | string | null | undefined) => Math.round(Number(value ?? 0) * 100);

export function deliveredQuantity(order: OrderWithDeliveries) {
  return order.deliveries.reduce((sum, delivery) => sum + h(delivery.quantity), 0) / 100;
}

export function outstandingOnOrder(order: OrderWithDeliveries) {
  return (h(order.quantity) - Math.round(deliveredQuantity(order) * 100)) / 100;
}

/** Everything arrived, or the site engineer closed the rest short. */
export function isDeliveryDone(order: OrderWithDeliveries) {
  return order.closed_short || outstandingOnOrder(order) <= 0;
}

/** The PO on file (a replaced PO stays as history). Empty for roles that cannot see POs. */
export function activePo(order: OrderWithDeliveries): PurchaseOrderPoRow | null {
  return order.pos.find((po) => !po.replaced_at) ?? null;
}

export function livePayments(order: OrderWithDeliveries) {
  return order.payments.filter((payment) => !payment.voided_at).sort((a, b) => a.paid_on.localeCompare(b.paid_on));
}

/** Money on one order, computed (never stored as a status). */
export function orderMoney(order: OrderWithDeliveries) {
  const totalCents: Cents = toCents(order.total_price);
  const paidCents = livePayments(order).reduce((sum, payment) => sum + toCents(payment.amount), 0);
  const deliveredCents = Math.min(totalCents, lineTotalCents(Math.round(deliveredQuantity(order) * 100), toCents(order.unit_price)));
  return {
    totalCents,
    paidCents,
    unpaidCents: Math.max(0, totalCents - paidCents),
    deliveredCents,
    /** Value of goods delivered but not yet paid for. */
    owedForDeliveredCents: Math.max(0, deliveredCents - paidCents),
  };
}

/**
 * Status label with the detail that matters: PO or not, and what is still open.
 * `showMoney` is false for engineers: they never see whether an order is paid (D-044).
 */
export function orderStatusMeta(order: OrderWithDeliveries, showMoney = true): { label: string; tone: BadgeTone } {
  if (order.status === "issued" || (order.status === "settled" && !showMoney)) {
    const outstanding = outstandingOnOrder(order);
    const head = order.po_issued_at ? "PO issued" : "Ordered (no PO)";
    if (!isDeliveryDone(order)) return { label: `${head} · ${formatQuantity(outstanding)} to arrive`, tone: "info" };
    if (!showMoney) return { label: order.closed_short ? "Closed short" : "Delivered", tone: "success" };
    return { label: `${head} · delivered, not fully paid`, tone: "info" };
  }
  return ORDER_STATUS[order.status];
}

export function requestQuantities(request: RequestWithOrders) {
  const live = request.orders.filter((order) => order.status !== "cancelled");
  const ordered = live.reduce((sum, order) => sum + h(order.quantity), 0);
  const received = live.reduce((sum, order) => sum + Math.round(deliveredQuantity(order) * 100), 0);
  return {
    approved: Number(request.quantity),
    ordered: ordered / 100,
    received: received / 100,
    /** Still to be ordered against the approved quantity. */
    balance: Math.max(0, h(request.quantity) - ordered) / 100,
  };
}

export function lastApprovedPrice(request: RequestWithOrders): number | null {
  const approved = request.orders
    .filter((order) => order.ceo_approved_at)
    .sort((a, b) => (a.ceo_approved_at! < b.ceo_approved_at! ? 1 : -1))[0];
  return approved ? Number(approved.unit_price) : null;
}

export type PurchaseViewer = {
  role: AppRole;
  userId: string;
  isSiteEngineer: boolean;
  projectStatus: ProjectStatus;
};

export type RequestActionKey = "approve" | "return" | "resubmit" | "withdraw" | "cancel" | "close" | "order" | "requestMore";
export type OrderActionKey =
  | "approvePrice" | "returnPrice" | "revise" | "upload" | "cancel" | "recordDelivery" | "closeShort" | "voidPayment";

/** Request-level actions for this viewer. Mirrors the purchasing RPC checks. */
export function requestActionsFor(request: RequestWithOrders, viewer: PurchaseViewer): RequestActionKey[] {
  const active = viewer.projectStatus === "active";
  const running = active || viewer.projectStatus === "on_hold";
  const hasOrders = request.orders.some((order) => order.status !== "cancelled");
  const hasUnissuedOrders = request.orders.some((order) => UNISSUED_ORDER.includes(order.status));
  const actions: RequestActionKey[] = [];

  if (viewer.role === "ceo") {
    if (active && request.status === "submitted") actions.push("approve", "return");
    if (!hasOrders && ["submitted", "returned", "approved"].includes(request.status)) actions.push("cancel");
  }
  if (viewer.role === "purchaser" && request.purchaser_id === viewer.userId && running && request.status === "approved") {
    actions.push("order");
  }
  if (canRunSite(viewer.role) && viewer.isSiteEngineer) {
    if (active && request.status === "returned") actions.push("resubmit");
    if (request.status === "submitted") actions.push("withdraw");
    if (["submitted", "returned"].includes(request.status)) actions.push("cancel");
    if (running && request.status === "approved" && !hasUnissuedOrders) actions.push("close");
    if (active && ["approved", "completed", "closed"].includes(request.status)) actions.push("requestMore");
  }
  return actions;
}

/** Order-level actions for this viewer. */
export function orderActionsFor(order: OrderWithDeliveries, viewer: PurchaseViewer): OrderActionKey[] {
  const active = viewer.projectStatus === "active";
  const running = active || viewer.projectStatus === "on_hold";
  const actions: OrderActionKey[] = [];
  const unissued = UNISSUED_ORDER.includes(order.status);
  const canUpload = running && (order.status === "approved" || order.status === "issued");

  if (viewer.role === "ceo") {
    if (active && order.status === "price_pending") actions.push("approvePrice", "returnPrice");
    if (unissued) actions.push("cancel");
    if (order.payments.some((payment) => !payment.voided_at)) actions.push("voidPayment");
  }
  if (viewer.role === "purchaser" && order.purchaser_id === viewer.userId && running) {
    if (unissued) actions.push("revise");
    if (canUpload) actions.push("upload");
    if (unissued) actions.push("cancel");
  }
  // Accounting records supplier payments on any order (receipts only; the PO is the purchaser's).
  if (viewer.role === "accounting" && canUpload && orderMoney(order).unpaidCents > 0) actions.push("upload");
  if (canRunSite(viewer.role) && viewer.isSiteEngineer && running && order.status === "issued" && !isDeliveryDone(order)) {
    actions.push("recordDelivery", "closeShort");
  }
  return actions;
}

export function isOpenOrder(order: OrderWithDeliveries) {
  return OPEN_ORDER.includes(order.status);
}

/** Purchaser work queues. A request can appear in more than one. */
export const PURCHASER_QUEUES: { title: string; needsAction: boolean; match: (request: RequestWithOrders) => boolean }[] = [
  {
    title: "Needs an order (approved balance left)",
    needsAction: true,
    match: (request) => request.status === "approved" && requestQuantities(request).balance > 0,
  },
  { title: "Price returned by the CEO", needsAction: true, match: (request) => request.orders.some((order) => order.status === "price_returned") },
  { title: "Approved — upload the PO or pay", needsAction: true, match: (request) => request.orders.some((order) => order.status === "approved") },
  { title: "Waiting for CEO price approval", needsAction: false, match: (request) => request.orders.some((order) => order.status === "price_pending") },
  { title: "PO issued — delivery or payment still open", needsAction: false, match: (request) => request.orders.some((order) => order.status === "issued") },
  { title: "Completed or closed", needsAction: false, match: (request) => ["completed", "closed", "cancelled"].includes(request.status) },
];

/**
 * Latest PO payment terms per supplier (lower-case name), from the orders the viewer can
 * see. A new PO for the same supplier starts with these terms (D-052).
 */
export function lastTermsBySupplier(requests: RequestWithOrders[]): Record<string, PoPaymentTerms> {
  const latest: Record<string, { at: string; terms: PoPaymentTerms }> = {};
  for (const order of requests.flatMap((request) => request.orders)) {
    const key = order.supplier_name.trim().toLowerCase().replace(/\s+/g, " ");
    for (const po of order.pos) {
      const at = `${po.po_date}|${po.created_at}`;
      if (!latest[key] || at > latest[key].at) latest[key] = { at, terms: po.payment_terms };
    }
  }
  return Object.fromEntries(Object.entries(latest).map(([key, value]) => [key, value.terms]));
}
