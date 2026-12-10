import { lineTotalCents, toCents, type Cents } from "@/lib/money";
import type { ExpenseWithAllocations, ProjectRow, PurchaseOrderStatus, RequestWithOrders } from "@/types/app";
import type { EstimateWithItems } from "@/features/projects/server/getProjectWorkspace";
import { lastApprovedPrice, requestQuantities } from "@/features/purchasing/utils/purchaseStatus";

/**
 * Cost buckets (D-030 as changed by D-046):
 * - pending: requests awaiting the CEO, unordered approved balances, prices awaiting the CEO,
 *   and expenses waiting for CEO approval
 * - committed: approved orders with no PO and no payment yet
 * - actual: orders with a PO uploaded or any payment (the full order amount, paid or not,
 *   delivered or not; closed short keeps the full amount), plus CEO-approved expenses
 */
export type CostBuckets = {
  pendingCents: Cents;
  committedCents: Cents;
  actualCents: Cents;
};

export type CostLine = CostBuckets & {
  key: string;
  boqLabel: string | null;
  label: string;
  /** Estimate cost category, null when unplanned or a scope-level row. */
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
  /** The approved estimate's direct cost (the cost budget); 0 before approval. No ceiling (D-129). */
  baselineCents: Cents;
  /** Cost budget minus committed and actual. */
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
    else if (order.status === "approved") buckets.committedCents += total;
    else if (order.status === "issued" || order.status === "settled") buckets.actualCents += total;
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

/**
 * Planned vs used per estimate line. `expenses` is empty for roles that cannot see
 * Accounting's expenses (engineers, for now — D-045 open question).
 */
export function buildCostSummary(
  project: ProjectRow,
  approvedEstimate: EstimateWithItems | null,
  purchases: RequestWithOrders[],
  expenses: ExpenseWithAllocations[] = [],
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

  // Accounting's expenses: approved = actual, waiting for the CEO = pending. Returned and voided don't count.
  const scopeLabels = new Map((approvedEstimate?.boq ?? []).map((item) => [item.id, `${item.item_no} ${item.scope}`]));
  for (const expense of expenses) {
    if (expense.status !== "approved" && expense.status !== "submitted") continue;
    for (const allocation of expense.allocations) {
      let line = allocation.estimate_item_id ? lines.get(allocation.estimate_item_id) : undefined;
      if (!line) {
        const key = `scope-${allocation.boq_item_id}`;
        line = lines.get(key) ?? blankLine(key, "Other costs on this scope", scopeLabels.get(allocation.boq_item_id) ?? null, null, null, 0);
        lines.set(key, line);
      }
      if (expense.status === "approved") line.actualCents += toCents(allocation.amount);
      else line.pendingCents += toCents(allocation.amount);
    }
  }

  const allLines = [...lines.values()];
  if (unplanned.requestedQuantity > 0) allLines.push(unplanned);
  const sum = (pick: (line: CostLine) => Cents) => allLines.reduce((total, line) => total + pick(line), 0);
  const baselineCents = approvedEstimate ? toCents(approvedEstimate.total) : 0;
  const committedCents = sum((line) => line.committedCents);
  const actualCents = sum((line) => line.actualCents);

  return {
    baselineCents,
    pendingCents: sum((line) => line.pendingCents),
    committedCents,
    actualCents,
    remainingCents: baselineCents - committedCents - actualCents,
    lines: allLines,
  };
}
