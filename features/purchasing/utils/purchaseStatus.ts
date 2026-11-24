import type { BadgeTone } from "@/components/app/StatusBadge";
import type { AppRole } from "@/lib/auth/routeAccess";
import type {
  DeliveryCondition, OrderWithDeliveries, ProjectStatus, PurchasePriority, PurchaseOrderStatus,
  PurchaseRequestStatus, RequestWithOrders,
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
  return request.source === "site" ? `${request.requester_name ?? "Site"} (site, no login)` : nameOf(request.requested_by);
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
  ready_to_pay: { label: "Ready to pay", tone: "info" },
  paid: { label: "Paid — awaiting delivery", tone: "info" },
  received: { label: "Received", tone: "success" },
  cancelled: { label: "Cancelled", tone: "muted" },
};

export const APPROVAL_REASON_LABELS: Record<string, string> = {
  first_price: "first price for this request",
  higher_price: "price is higher than the last approved price",
  over_balance: "quantity is more than the approved balance",
};

export const PRIORITY_LABELS: Record<PurchasePriority, string> = {
  low: "Low", medium: "Medium", high: "High", urgent: "Urgent",
};

export const CONDITION_LABELS: Record<DeliveryCondition, string> = {
  good: "Good condition",
  partly_damaged: "Some items damaged",
  damaged: "Damaged",
};

const OPEN_ORDER: PurchaseOrderStatus[] = ["price_pending", "price_returned", "ready_to_pay", "paid"];

/** Quantities in hundredths to avoid float drift. */
const h = (value: number | string | null | undefined) => Math.round(Number(value ?? 0) * 100);

export function deliveredQuantity(order: OrderWithDeliveries) {
  return order.deliveries.reduce((sum, delivery) => sum + h(delivery.quantity), 0) / 100;
}

export function outstandingOnOrder(order: OrderWithDeliveries) {
  return (h(order.quantity) - Math.round(deliveredQuantity(order) * 100)) / 100;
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
export type OrderActionKey = "approvePrice" | "returnPrice" | "revise" | "pay" | "cancel" | "recordDelivery" | "closeShort";

/** Request-level actions for this viewer. Mirrors the purchasing RPC checks. */
export function requestActionsFor(request: RequestWithOrders, viewer: PurchaseViewer): RequestActionKey[] {
  const active = viewer.projectStatus === "active";
  const running = active || viewer.projectStatus === "on_hold";
  const hasOrders = request.orders.some((order) => order.status !== "cancelled");
  const hasUnpaidOrders = request.orders.some((order) => ["price_pending", "price_returned", "ready_to_pay"].includes(order.status));
  const actions: RequestActionKey[] = [];

  if (viewer.role === "ceo") {
    if (active && request.status === "submitted") actions.push("approve", "return");
    if (!hasOrders && ["submitted", "returned", "approved"].includes(request.status)) actions.push("cancel");
  }
  if (viewer.role === "purchaser" && request.purchaser_id === viewer.userId && running && request.status === "approved") {
    actions.push("order");
  }
  if (viewer.role === "engineer" && viewer.isSiteEngineer) {
    if (active && request.status === "returned") actions.push("resubmit");
    if (request.status === "submitted") actions.push("withdraw");
    if (["submitted", "returned"].includes(request.status)) actions.push("cancel");
    if (running && request.status === "approved" && !hasUnpaidOrders) actions.push("close");
    if (active && ["approved", "completed", "closed"].includes(request.status)) actions.push("requestMore");
  }
  return actions;
}

/** Order-level actions for this viewer. */
export function orderActionsFor(order: OrderWithDeliveries, viewer: PurchaseViewer): OrderActionKey[] {
  const active = viewer.projectStatus === "active";
  const running = active || viewer.projectStatus === "on_hold";
  const actions: OrderActionKey[] = [];
  const unpaid = ["price_pending", "price_returned", "ready_to_pay"].includes(order.status);

  if (viewer.role === "ceo") {
    if (active && order.status === "price_pending") actions.push("approvePrice", "returnPrice");
    if (unpaid) actions.push("cancel");
  }
  if (viewer.role === "purchaser" && order.purchaser_id === viewer.userId && running) {
    if (unpaid) actions.push("revise");
    if (order.status === "ready_to_pay") actions.push("pay");
    if (unpaid) actions.push("cancel");
  }
  if (viewer.role === "engineer" && viewer.isSiteEngineer && running && order.status === "paid") {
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
  { title: "Ready to pay", needsAction: true, match: (request) => request.orders.some((order) => order.status === "ready_to_pay") },
  { title: "Waiting for CEO price approval", needsAction: false, match: (request) => request.orders.some((order) => order.status === "price_pending") },
  { title: "Paid — waiting for delivery", needsAction: false, match: (request) => request.orders.some((order) => order.status === "paid") },
  { title: "Completed or closed", needsAction: false, match: (request) => ["completed", "closed", "cancelled"].includes(request.status) },
];
