import { lineTotalCents, toCents, type Cents } from "@/lib/money";
import type { ProjectRow, PurchaseOrderStatus, RequestWithOrders } from "@/types/app";
import type { EstimateWithItems } from "@/features/projects/server/getProjectWorkspace";
import { deliveredQuantity, lastApprovedPrice, requestQuantities } from "@/features/purchasing/utils/purchaseStatus";

export type CostBuckets = {
  /** Not yet approved: requests awaiting the CEO, unordered approved balances, prices awaiting the CEO. */
  pendingCents: Cents;
  /** Approved orders not yet delivered (ready to pay, or paid and still arriving). */
  committedCents: Cents;
  /** Delivered to site (paid orders closed short count in full). */
  actualCents: Cents;
};

export type CostLine = CostBuckets & {
  key: string;
  boqLabel: string | null;
  label: string;
  /** Estimate cost category (labor/subcontract are planned only), null when unplanned. */
  category: string | null;
  /** A request on this line asked for more than the estimate. */
  aboveEstimate: boolean;
  unit: string | null;
  plannedQuantity: number | null;
  plannedCents: Cents;
  requestedQuantity: number;
  receivedQuantity: number;
};

export type CostSummary = CostBuckets & {
  ceilingCents: Cents;
  baselineCents: Cents;
  /** Ceiling minus committed and actual. */
  remainingCents: Cents;
  lines: CostLine[];
};

const PENDING_ORDER: PurchaseOrderStatus[] = ["price_pending", "price_returned"];
const qtyH = (value: number | string | null | undefined) => Math.round(Number(value ?? 0) * 100);

/** Adds one request's money into the buckets. */
export function requestCostBuckets(request: RequestWithOrders): CostBuckets {
  const buckets: CostBuckets = { pendingCents: 0, committedCents: 0, actualCents: 0 };
  if (request.status === "cancelled") return buckets;

  for (const order of request.orders) {
    if (order.status === "cancelled") continue;
    const total = toCents(order.total_price);
    if (PENDING_ORDER.includes(order.status)) buckets.pendingCents += total;
    else if (order.status === "ready_to_pay") buckets.committedCents += total;
    else if (order.status === "received") buckets.actualCents += total;
    else if (order.status === "paid") {
      const delivered = Math.min(total, lineTotalCents(Math.round(deliveredQuantity(order) * 100), toCents(order.unit_price)));
      buckets.actualCents += delivered;
      buckets.committedCents += total - delivered;
    }
  }

  // Value not yet ordered: whole request while awaiting the CEO, open balance once approved.
  const unitCents = toCents(lastApprovedPrice(request) ?? request.estimated_unit_cost ?? 0);
  if (request.status === "submitted" || request.status === "returned") {
    buckets.pendingCents += lineTotalCents(qtyH(request.quantity), unitCents);
  } else if (request.status === "approved") {
    buckets.pendingCents += lineTotalCents(Math.round(requestQuantities(request).balance * 100), unitCents);
  }
  return buckets;
}

function blankLine(key: string, label: string, boqLabel: string | null, unit: string | null, plannedQuantity: number | null, plannedCents: Cents, category: string | null = null): CostLine {
  return {
    key, label, boqLabel, unit, plannedQuantity, plannedCents, category, aboveEstimate: false,
    requestedQuantity: 0, receivedQuantity: 0, pendingCents: 0, committedCents: 0, actualCents: 0,
  };
}

export function buildCostSummary(
  project: ProjectRow,
  approvedEstimate: EstimateWithItems | null,
  purchases: RequestWithOrders[],
): CostSummary {
  const lines = new Map<string, CostLine>();
  for (const item of approvedEstimate?.boq ?? []) {
    for (const line of item.lines) {
      lines.set(line.id, blankLine(line.id, line.description, `${item.item_no} ${item.scope}`, line.unit, Number(line.quantity), toCents(line.line_total), line.category));
    }
  }
  const unplanned = blankLine("unplanned", "Unplanned purchases", null, null, null, 0);

  for (const request of purchases) {
    if (request.status === "cancelled") continue;
    const line = (request.estimate_item_id && lines.get(request.estimate_item_id)) || unplanned;
    const buckets = requestCostBuckets(request);
    line.requestedQuantity += Number(request.quantity);
    if (request.above_estimate && ["submitted", "approved"].includes(request.status)) line.aboveEstimate = true;
    line.receivedQuantity += requestQuantities(request).received;
    line.pendingCents += buckets.pendingCents;
    line.committedCents += buckets.committedCents;
    line.actualCents += buckets.actualCents;
  }

  const allLines = [...lines.values()];
  if (unplanned.requestedQuantity > 0) allLines.push(unplanned);
  const sum = (pick: (line: CostLine) => Cents) => allLines.reduce((total, line) => total + pick(line), 0);
  const ceilingCents = toCents(project.budget_ceiling);
  const committedCents = sum((line) => line.committedCents);
  const actualCents = sum((line) => line.actualCents);

  return {
    ceilingCents,
    baselineCents: approvedEstimate ? toCents(approvedEstimate.total) : 0,
    pendingCents: sum((line) => line.pendingCents),
    committedCents,
    actualCents,
    remainingCents: ceilingCents - committedCents - actualCents,
    lines: allLines,
  };
}
