import type { BadgeTone } from "@/components/app/StatusBadge";
import { formatDateTime } from "@/lib/dates";
import { formatPeso, formatPesoValue, formatQuantity, sumCents, toCents } from "@/lib/money";
import {
  PRIORITY_LABELS, REQUEST_STATUS, deliveredQuantity, lastApprovedPrice, outstandingOnOrder, requestQuantities,
} from "@/features/purchasing/utils/purchaseStatus";
import type { OrderWithDeliveries, ProjectStatus, RequestWithOrders } from "@/types/app";

/**
 * Purchaser board: every request appears once, with the one thing that happens next.
 * Pure helpers — built on the server and passed to the client board.
 */

export type BoardStage = "returned" | "pay" | "order" | "first" | "with_ceo" | "arriving" | "done";
export type BoardTab = "mine" | "waiting" | "done";

export const STAGE_META: Record<BoardStage, { label: string; tone: BadgeTone; tab: BoardTab }> = {
  returned: { label: "Price returned", tone: "danger", tab: "mine" },
  pay: { label: "Ready to pay", tone: "warning", tab: "mine" },
  order: { label: "Order the balance", tone: "warning", tab: "mine" },
  first: { label: "Needs first order", tone: "warning", tab: "mine" },
  with_ceo: { label: "Price with CEO", tone: "muted", tab: "waiting" },
  arriving: { label: "Paid, arriving", tone: "info", tab: "waiting" },
  done: { label: "Done", tone: "success", tab: "done" },
};

/** Quantities in hundredths of a unit, for the stacked progress bar. */
export type QuantitySegments = { total: number; received: number; paid: number; ordered: number; notOrdered: number };

export type DueInfo = { text: string; late: boolean };

export type BoardItem = {
  request: RequestWithOrders;
  projectName: string;
  projectStatus: ProjectStatus;
  requestedByName: string;
  stage: BoardStage;
  stageLabel: string;
  /** The order the next step is about (returned / ready-to-pay order). */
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
  const paid = live.filter((order) => order.status === "paid").reduce((sum, order) => sum + h(outstandingOnOrder(order)), 0);
  const ordered = live
    .filter((order) => ["price_pending", "price_returned", "ready_to_pay"].includes(order.status))
    .reduce((sum, order) => sum + h(order.quantity), 0);
  const total = h(request.quantity);
  const notOrdered = request.status === "approved" ? h(requestQuantities(request).balance) : 0;
  return { total: Math.max(total, received + paid + ordered + notOrdered), received, paid, ordered, notOrdered };
}

function stageFor(request: RequestWithOrders): { stage: BoardStage; focus: OrderWithDeliveries | null } {
  const live = request.orders.filter((order) => order.status !== "cancelled");
  const find = (status: OrderWithDeliveries["status"]) => live.find((order) => order.status === status) ?? null;
  if (request.status !== "approved") return { stage: "done", focus: null };
  const returned = find("price_returned");
  if (returned) return { stage: "returned", focus: returned };
  const pay = find("ready_to_pay");
  if (pay) return { stage: "pay", focus: pay };
  if (requestQuantities(request).balance > 0) return { stage: live.length ? "order" : "first", focus: null };
  const pending = find("price_pending");
  if (pending) return { stage: "with_ceo", focus: pending };
  const paid = find("paid");
  if (paid) return { stage: "arriving", focus: paid };
  return { stage: "done", focus: null };
}

function arrivingQuantity(request: RequestWithOrders) {
  return request.orders.filter((order) => order.status === "paid").reduce((sum, order) => sum + h(outstandingOnOrder(order)), 0) / 100;
}

export function buildBoardItem(
  request: RequestWithOrders,
  context: { projectName: string; projectStatus: ProjectStatus; requestedByName: string; today: string },
): BoardItem {
  const { stage, focus } = stageFor(request);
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
    case "pay":
      whereText = focus?.ceo_approved_at
        ? `${formatPesoValue(focus.total_price)} approved by the CEO`
        : `${formatPesoValue(focus?.total_price)} · within the approved price`;
      primaryLabel = "Pay and upload receipt";
      ruleHint = "After paying, attach the official receipt or invoice.";
      break;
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
      whereText = `${formatPesoValue(focus?.total_price)} waiting for the CEO`;
      break;
    case "arriving":
      whereText = `${formatQuantity(arriving)} ${unit} to arrive · site engineer records it`;
      break;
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

export type PipelineStat = { key: BoardStage | "needs_order"; step: number; label: string; count: number; detail: string; yourMove: boolean };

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
  const pay = ordersIn("ready_to_pay");
  const withCeo = ordersIn("price_pending");
  const paid = ordersIn("paid");

  return [
    { key: "needs_order", step: 1, label: "Needs an order", count: needsOrder.length, yourMove: true,
      detail: estimated > 0 ? `≈ ${formatPeso(estimated)} to buy` : plural(needsOrder.length, "request") },
    { key: "returned", step: 2, label: "Price returned", count: returned.length, detail: total(returned), yourMove: true },
    { key: "pay", step: 3, label: "Ready to pay", count: pay.length, detail: total(pay), yourMove: true },
    { key: "with_ceo", step: 4, label: "Price with CEO", count: withCeo.length, detail: total(withCeo), yourMove: false },
    { key: "arriving", step: 5, label: "Paid, arriving", count: paid.length, detail: total(paid), yourMove: false },
  ];
}

/** Mobile summary: your-move count, amount ready to pay, late items. */
export function boardSummary(items: BoardItem[]) {
  const toPay = sumCents(
    items.flatMap((item) => item.request.orders).filter((order) => order.status === "ready_to_pay").map((order) => toCents(order.total_price)),
  );
  return {
    yourMove: items.filter((item) => STAGE_META[item.stage].tab === "mine").length,
    toPay: formatPeso(toPay),
    late: items.filter((item) => item.due?.late).length,
  };
}
