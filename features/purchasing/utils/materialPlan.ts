import type { BadgeTone } from "@/components/app/StatusBadge";
import { toCents } from "@/lib/money";
import { outstandingOnOrder, requestQuantities } from "@/features/purchasing/utils/purchaseStatus";
import type { BoqItemWithLines, OrderWithDeliveries, RequestWithOrders } from "@/types/app";

/** Every purchasable estimate line with how much was requested and received, plus one next action. */

export const NOT_PURCHASED = new Set(["labor", "subcontract"]);

export type PlannedLineOption = {
  id: string;
  label: string;
  itemName: string;
  unit: string;
  planned: number;
  requested: number;
  remaining: number;
  unitCost: number | null;
};

export type LineAction =
  | { kind: "record"; order: OrderWithDeliveries; request: RequestWithOrders }
  | { kind: "revise"; request: RequestWithOrders }
  | { kind: "request"; more: boolean }
  | { kind: "waiting" }
  | { kind: "none" };

export type PlanLine = {
  key: string;
  group: string;
  name: string;
  refs: string;
  unit: string;
  planned: number | null;
  requested: number;
  received: number;
  left: number | null;
  status: { label: string; tone: BadgeTone };
  action: LineAction;
  needsYou: boolean;
  inProgress: boolean;
  aboveBy: number;
  plannedLine: PlannedLineOption | null;
};

const h = (value: number | string | null | undefined) => Math.round(Number(value ?? 0) * 100);

/** Estimate quantity a request takes (closed requests count only what was ordered). */
export function quantityTaken(request: RequestWithOrders) {
  if (request.status === "cancelled") return 0;
  if (request.status === "closed") {
    return request.orders.filter((order) => order.status !== "cancelled").reduce((sum, order) => sum + h(order.quantity), 0) / 100;
  }
  return Number(request.quantity);
}

export function plannedLineOptions(boq: BoqItemWithLines[], purchases: RequestWithOrders[]): PlannedLineOption[] {
  return boq.flatMap((item) =>
    item.lines
      .filter((line) => !NOT_PURCHASED.has(line.category))
      .map((line) => {
        const requested = purchases.filter((r) => r.estimate_item_id === line.id).reduce((sum, r) => sum + h(quantityTaken(r)), 0) / 100;
        return {
          id: line.id,
          label: `${item.item_no} ${item.scope} · ${line.description}`,
          itemName: line.description,
          unit: line.unit,
          planned: Number(line.quantity),
          requested,
          remaining: (h(line.quantity) - h(requested)) / 100,
          unitCost: line.unit_cost === null ? null : toCents(line.unit_cost) / 100,
        };
      }),
  );
}

const daysLate = (neededBy: string, today: string) =>
  Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${neededBy}T00:00:00Z`)) / 86_400_000);

function lineState(requests: RequestWithOrders[], planned: number | null, received: number, left: number | null, today: string) {
  const live = requests.filter((r) => r.status !== "cancelled");
  const orders = live.flatMap((r) => r.orders.map((order) => ({ order, request: r })));
  const arriving = orders.find(({ order }) => order.status === "issued" && !order.closed_short && outstandingOnOrder(order) > 0);
  const returned = live.find((r) => r.status === "returned");
  const has = (status: OrderWithDeliveries["status"]) => orders.some(({ order }) => order.status === status);
  const leftToRequest = left !== null && left > 0;

  if (arriving) {
    const late = daysLate(arriving.request.needed_by, today);
    return {
      status: { label: late > 0 ? `Arriving · ${late} ${late === 1 ? "day" : "days"} late` : "Arriving", tone: (late > 0 ? "warning" : "info") as BadgeTone },
      action: { kind: "record", ...arriving } as LineAction, needsYou: true, inProgress: true,
    };
  }
  if (returned) return { status: { label: "Returned — fix it", tone: "danger" as BadgeTone }, action: { kind: "revise", request: returned } as LineAction, needsYou: true, inProgress: false };
  if (live.some((r) => r.status === "submitted")) return { status: { label: "Request with CEO", tone: "muted" as BadgeTone }, action: { kind: "waiting" } as LineAction, needsYou: false, inProgress: true };
  if (has("price_pending")) return { status: { label: "Price with CEO", tone: "muted" as BadgeTone }, action: { kind: "waiting" } as LineAction, needsYou: false, inProgress: true };
  if (has("approved") || has("price_returned")) return { status: { label: "Purchaser issuing the PO", tone: "info" as BadgeTone }, action: { kind: "waiting" } as LineAction, needsYou: false, inProgress: true };
  if (live.some((r) => r.status === "approved" && requestQuantities(r).balance > 0)) {
    return { status: { label: "Purchaser ordering", tone: "info" as BadgeTone }, action: { kind: "waiting" } as LineAction, needsYou: false, inProgress: true };
  }
  const request = { kind: "request", more: live.length > 0 } as LineAction;
  if (live.length === 0) return { status: { label: "Not requested", tone: "muted" as BadgeTone }, action: leftToRequest ? request : { kind: "none" } as LineAction, needsYou: false, inProgress: false };
  if (planned !== null && received >= planned) return { status: { label: "Received", tone: "success" as BadgeTone }, action: { kind: "none" } as LineAction, needsYou: false, inProgress: false };
  return {
    status: { label: received > 0 ? "Part received" : "Requested", tone: "success" as BadgeTone },
    action: leftToRequest ? request : { kind: "none" } as LineAction, needsYou: false, inProgress: false,
  };
}

function refsText(requests: RequestWithOrders[]) {
  const live = requests.filter((r) => r.status !== "cancelled");
  if (live.length === 0) return "No requests yet";
  const orders = live.reduce((sum, r) => sum + r.orders.filter((order) => order.status !== "cancelled").length, 0);
  const latest = live[0];
  const state = latest.status === "returned" ? " returned by CEO" : latest.status === "completed" ? " completed" : "";
  return `#${latest.request_no}${state}${live.length > 1 ? ` +${live.length - 1}` : ""}${orders ? ` · ${orders} ${orders === 1 ? "order" : "orders"}` : ""}`;
}

export function buildMaterialPlan(boq: BoqItemWithLines[], purchases: RequestWithOrders[], today: string): PlanLine[] {
  const options = new Map(plannedLineOptions(boq, purchases).map((option) => [option.id, option]));
  const lines: PlanLine[] = [];

  for (const item of boq) {
    for (const line of item.lines.filter((entry) => !NOT_PURCHASED.has(entry.category))) {
      const requests = purchases.filter((r) => r.estimate_item_id === line.id);
      const option = options.get(line.id)!;
      const received = requests.reduce((sum, r) => sum + h(requestQuantities(r).received), 0) / 100;
      const state = lineState(requests, option.planned, received, option.remaining, today);
      lines.push({
        key: line.id, group: `${item.item_no} ${item.scope}`, name: line.description, refs: refsText(requests), unit: line.unit,
        planned: option.planned, requested: option.requested, received, left: option.remaining,
        aboveBy: Math.max(0, -option.remaining), plannedLine: option, ...state,
      });
    }
  }

  const unplanned = purchases.filter((r) => !r.estimate_item_id && r.status !== "cancelled");
  for (const request of unplanned) {
    const received = requestQuantities(request).received;
    const state = lineState([request], Number(request.quantity), received, null, today);
    lines.push({
      key: request.id, group: "Outside the estimate", name: request.item_name, refs: refsText([request]), unit: request.unit,
      planned: null, requested: Number(request.quantity), received, left: null, aboveBy: 0, plannedLine: null, ...state,
    });
  }
  return lines;
}

export function planStats(lines: PlanLine[]) {
  const purchasable = lines.filter((line) => line.planned !== null && line.group !== "Outside the estimate");
  const needs = lines.filter((line) => line.needsYou);
  const deliveries = needs.filter((line) => line.action.kind === "record").length;
  const notRequested = purchasable.filter((line) => line.requested === 0);
  return {
    needsYou: needs.length,
    needsText: [deliveries ? `${deliveries} ${deliveries === 1 ? "delivery" : "deliveries"}` : "", needs.length - deliveries ? `${needs.length - deliveries} returned` : ""].filter(Boolean).join(" · ") || "Nothing to do",
    notRequested: notRequested.length,
    nextNeeded: notRequested[0]?.name ?? null,
    inProgress: lines.filter((line) => line.inProgress).length,
    fullyReceived: purchasable.filter((line) => line.planned !== null && line.planned > 0 && line.received >= line.planned).length,
    purchasable: purchasable.length,
  };
}
