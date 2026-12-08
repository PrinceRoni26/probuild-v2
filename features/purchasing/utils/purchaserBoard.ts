import type { BadgeTone } from "@/components/app/StatusBadge";
import { formatDateTime } from "@/lib/dates";
import { formatPeso, formatPesoValue, formatQuantity, sumCents, toCents } from "@/lib/money";
import {
  PAYMENT_TERMS_LABELS, PRIORITY_LABELS, REQUEST_STATUS, UNISSUED_ORDER, activePo, deliveredQuantity, isDeliveryDone, lastApprovedPrice, orderMoney, outstandingOnOrder,
  requestQuantities,
} from "@/features/purchasing/utils/purchaseStatus";
import type { OrderWithDeliveries, ProjectStatus, RequestWithOrders } from "@/types/app";

/**
 * Purchaser board: every request appears once, with the one thing that happens next.
 * Pure helpers — built on the server and passed to the client board.
 */

export type BoardStage = "returned" | "upload" | "pay" | "order" | "first" | "with_ceo" | "arriving" | "done";
export type BoardTab = "mine" | "waiting" | "done";

export const STAGE_META: Record<BoardStage, { label: string; tone: BadgeTone; tab: BoardTab }> = {
  returned: { label: "Price returned", tone: "danger", tab: "mine" },
  upload: { label: "Upload PO or receipt", tone: "warning", tab: "mine" },
  pay: { label: "Pay the supplier", tone: "warning", tab: "mine" },
  order: { label: "Order the balance", tone: "warning", tab: "mine" },
  first: { label: "Needs first order", tone: "warning", tab: "mine" },
  with_ceo: { label: "Price with CEO", tone: "muted", tab: "waiting" },
  arriving: { label: "PO issued, arriving", tone: "info", tab: "waiting" },
  done: { label: "Done", tone: "success", tab: "done" },
};

/** Quantities in hundredths of a unit, for the stacked progress bar. */
export type QuantitySegments = { total: number; received: number; issued: number; ordered: number; notOrdered: number };

export type DueInfo = { text: string; late: boolean };

export type BoardItem = {
  request: RequestWithOrders;
  projectName: string;
  projectStatus: ProjectStatus;
  requestedByName: string;
  stage: BoardStage;
  stageLabel: string;
  /** The order the next step is about (returned order, or approved order waiting for its PO). */
  focusOrderId: string | null;
  whereText: string;
  quantityText: string;
  segments: QuantitySegments;
  due: DueInfo | null;
  primaryLabel: string | null;
  ruleHint: string | null;
  priorityLabel: string;
  quantities: ReturnType<typeof requestQuantities>;
  searchText: string;
};

const h = (value: number | string | null | undefined) => Math.round(Number(value ?? 0) * 100);
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

export function dueInfo(neededBy: string, today: string): DueInfo {
  const days = Math.round((Date.parse(`${neededBy.slice(0, 10)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (days < 0) return { text: `${plural(-days, "day")} late`, late: true };
  if (days === 0) return { text: "due today", late: false };
  return { text: `in ${plural(days, "day")}`, late: false };
}

export function quantitySegments(request: RequestWithOrders): QuantitySegments {
  const live = request.orders.filter((order) => order.status !== "cancelled");
  const received = live.reduce((sum, order) => sum + h(deliveredQuantity(order)), 0);
  const issued = live
    .filter((order) => order.status === "issued" && !order.closed_short)
    .reduce((sum, order) => sum + Math.max(0, h(outstandingOnOrder(order))), 0);
  const ordered = live
    .filter((order) => UNISSUED_ORDER.includes(order.status))
    .reduce((sum, order) => sum + h(order.quantity), 0);
  const total = h(request.quantity);
  const notOrdered = request.status === "approved" ? h(requestQuantities(request).balance) : 0;
  return { total: Math.max(total, received + issued + ordered + notOrdered), received, issued, ordered, notOrdered };
}

/**
 * Paying is the purchaser's next step when an issued order has an unpaid balance that is
 * due (D-052): pay before delivery (due on the PO date), downpayment not yet paid, cash on
 * delivery once something arrived, a credit balance due within 7 days, or no PO at all.
 */
export function paymentDue(order: OrderWithDeliveries, today: string) {
  if (order.status !== "issued") return false;
  const money = orderMoney(order);
  if (money.unpaidCents <= 0) return false;
  const po = activePo(order);
  if (!po) return true;
  switch (po.payment_terms) {
    case "pay_before_delivery":
      return true;
    case "cash_on_delivery":
      return deliveredQuantity(order) > 0;
    case "downpayment_credit":
      if (money.paidCents < toCents(po.downpayment)) return true;
      break;
  }
  if (!po.balance_due_date) return false;
  return (Date.parse(`${po.balance_due_date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000 <= 7;
}

function stageFor(request: RequestWithOrders, today: string): { stage: BoardStage; focus: OrderWithDeliveries | null } {
  const live = request.orders.filter((order) => order.status !== "cancelled");
  const find = (status: OrderWithDeliveries["status"]) => live.find((order) => order.status === status) ?? null;
  if (request.status !== "approved") return { stage: "done", focus: null };
  const returned = find("price_returned");
  if (returned) return { stage: "returned", focus: returned };
  const upload = find("approved");
  if (upload) return { stage: "upload", focus: upload };
  const toPay = live.find((order) => paymentDue(order, today));
  if (toPay) return { stage: "pay", focus: toPay };
  if (requestQuantities(request).balance > 0) return { stage: live.length ? "order" : "first", focus: null };
  const pending = find("price_pending");
  if (pending) return { stage: "with_ceo", focus: pending };
  const issued = live.find((order) => order.status === "issued" && !isDeliveryDone(order)) ?? find("issued");
  if (issued) return { stage: "arriving", focus: issued };
  return { stage: "done", focus: null };
}

function arrivingQuantity(request: RequestWithOrders) {
  return request.orders
    .filter((order) => order.status === "issued" && !order.closed_short)
    .reduce((sum, order) => sum + Math.max(0, h(outstandingOnOrder(order))), 0) / 100;
}

export function buildBoardItem(
  request: RequestWithOrders,
  context: { projectName: string; projectStatus: ProjectStatus; requestedByName: string; today: string },
): BoardItem {
  const { stage, focus } = stageFor(request, context.today);
  const quantities = requestQuantities(request);
  const unit = request.unit;
  const arriving = arrivingQuantity(request);
  const lastPrice = lastApprovedPrice(request);
  const liveOrders = request.orders.filter((order) => order.status !== "cancelled").length;

  let whereText = "";
  let primaryLabel: string | null = null;
  let ruleHint: string | null = null;
  switch (stage) {
    case "returned":
      whereText = `CEO: ${focus?.return_reason ?? "asked for a new price"}`;
      primaryLabel = "Revise price";
      ruleHint = "Change the supplier or price. It goes back to the CEO only if it still needs approval.";
      break;
    case "upload":
      whereText = focus?.ceo_approved_at
        ? `${formatPesoValue(focus.total_price)} approved by the CEO`
        : `${formatPesoValue(focus?.total_price)} · within the approved price`;
      primaryLabel = "Upload PO or receipt";
      ruleHint = "Upload the signed PO (not a payment), or a receipt if you paid in cash with no PO.";
      break;
    case "pay": {
      const unpaid = focus ? orderMoney(focus).unpaidCents : 0;
      const po = focus ? activePo(focus) : null;
      whereText = `${formatPeso(unpaid)} unpaid · ${po ? PAYMENT_TERMS_LABELS[po.payment_terms] : "no PO"}`;
      primaryLabel = `Record payment · ${formatPeso(unpaid)}`;
      ruleHint = "Upload the receipt or invoice. A payment can't be more than the unpaid balance.";
      break;
    }
    case "order":
      whereText = arriving > 0
        ? `${plural(liveOrders, "order")} placed · ${formatQuantity(arriving)} ${unit} still arriving`
        : `${formatQuantity(quantities.ordered)} ${unit} already ordered`;
      primaryLabel = `Order ${formatQuantity(quantities.balance)} ${unit}`;
      ruleHint = lastPrice === null
        ? "The first price on a request goes to the CEO for approval."
        : `Skips CEO approval if it is ${formatQuantity(quantities.balance)} ${unit} or fewer at ${formatPesoValue(lastPrice)} per ${unit} or lower (last approved price).`;
      break;
    case "first":
      whereText = `Approved ${formatDateTime(request.reviewed_at).split(" ")[0]}, nothing ordered`;
      primaryLabel = "Add supplier and price";
      ruleHint = "The first price on a request goes to the CEO for approval.";
      break;
    case "with_ceo":
      whereText = `${formatPesoValue(focus?.total_price)} for approval`;
      break;
    case "arriving": {
      const unpaid = focus ? orderMoney(focus).unpaidCents : 0;
      whereText = arriving > 0
        ? `${formatQuantity(arriving)} ${unit} to arrive · site engineer records it`
        : "Everything delivered";
      if (unpaid > 0) whereText += ` · ${formatPeso(unpaid)} unpaid`;
      break;
    }
    case "done":
      whereText = request.status === "approved" ? "Everything received" : REQUEST_STATUS[request.status].label;
      break;
  }

  const stageLabel = stage === "done" && request.status !== "approved" ? REQUEST_STATUS[request.status].label : STAGE_META[stage].label;
  const notOrderedText = quantities.balance > 0 ? `${formatQuantity(quantities.balance)} not ordered` : "all ordered";
  const project = context.projectName;
  const suppliers = request.orders.map((order) => `${order.supplier_name} ${order.quotation_ref}`).join(" ");

  return {
    request,
    projectName: project,
    projectStatus: context.projectStatus,
    requestedByName: context.requestedByName,
    stage,
    stageLabel,
    focusOrderId: focus?.id ?? null,
    whereText,
    quantityText: request.status === "approved" ? notOrderedText : "",
    segments: quantitySegments(request),
    due: stage === "done" ? null : dueInfo(request.needed_by, context.today),
    primaryLabel,
    ruleHint,
    priorityLabel: PRIORITY_LABELS[request.priority],
    quantities,
    searchText: `${request.item_name} #${request.request_no} ${request.request_no} ${project} ${suppliers}`.toLowerCase(),
  };
}

/** Sort: your move first, then by needed-by date (late first). */
export function sortBoard(items: BoardItem[]) {
  const rank: Record<BoardTab, number> = { mine: 0, waiting: 1, done: 2 };
  return [...items].sort((a, b) => {
    const tab = rank[STAGE_META[a.stage].tab] - rank[STAGE_META[b.stage].tab];
    // Newest activity first within each tab (D-041).
    return tab !== 0 ? tab : b.request.updated_at.localeCompare(a.request.updated_at);
  });
}

export type PipelineStat = {
  key: BoardStage | "needs_order"; step: number; label: string; count: number;
  /** What is counted: "request" for step 1, "order" after that. */
  noun: "request" | "order";
  /** Money for this step, e.g. "₱1,000.00". Empty when count is 0 or there is no amount. */
  detail: string; yourMove: boolean;
};

/** The five purchasing steps, counted across all requests (a request can sit in more than one). */
export function pipelineStats(items: BoardItem[]): PipelineStat[] {
  const open = items.filter((item) => item.request.status === "approved");
  const orders = open.flatMap((item) => item.request.orders);
  const ordersIn = (status: OrderWithDeliveries["status"]) => orders.filter((order) => order.status === status);
  const total = (list: OrderWithDeliveries[]) => formatPeso(sumCents(list.map((order) => toCents(order.total_price))));

  const needsOrder = open.filter((item) => item.quantities.balance > 0);
  const estimated = sumCents(
    needsOrder
      .filter((item) => item.request.estimated_unit_cost !== null)
      .map((item) => Math.round((h(item.quantities.balance) * toCents(item.request.estimated_unit_cost)) / 100)),
  );
  const returned = ordersIn("price_returned");
  const upload = ordersIn("approved");
  const withCeo = ordersIn("price_pending");
  const issued = ordersIn("issued");

  const money = (list: OrderWithDeliveries[]) => (list.length ? total(list) : "");
  return [
    { key: "needs_order", step: 1, label: "Needs an order", count: needsOrder.length, noun: "request", yourMove: true,
      detail: estimated > 0 ? `Estimated ${formatPeso(estimated)}` : "" },
    { key: "returned", step: 2, label: "Price returned", count: returned.length, noun: "order", detail: money(returned) && `${money(returned)} total`, yourMove: true },
    { key: "upload", step: 3, label: "Upload PO or receipt", count: upload.length, noun: "order", detail: money(upload) && `${money(upload)} total`, yourMove: true },
    { key: "with_ceo", step: 4, label: "Price with CEO", count: withCeo.length, noun: "order", detail: money(withCeo) && `${money(withCeo)} total`, yourMove: false },
    { key: "arriving", step: 5, label: "PO issued, open", count: issued.length, noun: "order",
      detail: issued.length ? `${formatPeso(sumCents(issued.map((order) => orderMoney(order).unpaidCents)))} unpaid` : "", yourMove: false },
  ];
}

/** Mobile summary: your-move count, unpaid balance on open orders, late items. */
export function boardSummary(items: BoardItem[]) {
  const toPay = sumCents(
    items.flatMap((item) => item.request.orders)
      .filter((order) => order.status === "approved" || order.status === "issued")
      .map((order) => orderMoney(order).unpaidCents),
  );
  return {
    yourMove: items.filter((item) => STAGE_META[item.stage].tab === "mine").length,
    toPay: formatPeso(toPay),
    late: items.filter((item) => item.due?.late).length,
  };
}

/** Whether a request belongs under one of the five step boxes (clicking a box filters the list). */
export function matchesStat(item: BoardItem, key: PipelineStat["key"]) {
  if (item.request.status !== "approved") return false;
  if (key === "needs_order") return item.quantities.balance > 0;
  const status = { returned: "price_returned", upload: "approved", with_ceo: "price_pending", arriving: "issued" }[key as string];
  return Boolean(status) && item.request.orders.some((order) => order.status === status);
}
