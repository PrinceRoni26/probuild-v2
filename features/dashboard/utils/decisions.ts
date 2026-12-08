import type { BadgeTone } from "@/components/app/StatusBadge";
import type { LaborDecision } from "@/features/dashboard/utils/laborDecision";
import { formatDate } from "@/lib/dates";
import { formatPeso, formatQuantity, lineTotalCents, toCents, type Cents } from "@/lib/money";
import { lastApprovedPrice, requesterLabel } from "@/features/purchasing/utils/purchaseStatus";
import { CATEGORY_LABELS, allocationText, periodText, expenseTitle, type LineLookup } from "@/features/accounting/utils/expenses";
import { estimateMoney } from "@/features/estimates/utils/quotation";
import type { PendingBoq } from "@/features/estimates/server/getPendingEstimates";
import type {
  EstimateItemRow, EstimateRow, ExpenseWithAllocations, OrderWithDeliveries, ProjectRow, RequestWithOrders,
} from "@/types/app";

/** One thing waiting for the CEO: an order price, a purchase request, an estimate, or an expense. Built on the server. */

export type DecisionKind = "price" | "request" | "estimate" | "expense";
export type Flag = { label: string; tone: BadgeTone };
export type Fact = { label: string; value: string };

const PRIORITY_FLAG: Partial<Record<string, Flag>> = {
  urgent: { label: "Urgent", tone: "danger" },
  high: { label: "High priority", tone: "warning" },
};
const PRIORITY_TEXT: Record<string, string> = { low: "Low", medium: "Medium", high: "High", urgent: "Urgent" };

/** Urgent first, then high, then the rest (D-083). */
export function priorityRank(item: DecisionItem) {
  return item.priority?.label === "Urgent" ? 0 : item.priority ? 1 : 2;
}
export type PriceBar = { label: string; cents: Cents; highlight: boolean };
export type BudgetImpact = { baselineCents: Cents; baselineLabel: string; usedCents: Cents; thisCents: Cents };

export type DecisionItem = {
  key: string;
  kind: DecisionKind;
  kindLabel: string;
  projectId: string;
  projectName: string;
  projectActive: boolean;
  title: string;
  meta: string;
  amountCents: Cents | null;
  approx: boolean;
  flag: Flag;
  /** Site engineer's priority, shown only when high or urgent (D-083). */
  priority?: Flag;
  waitingSince: string;
  ageText: string;
  why: string;
  summary: string;
  facts: Fact[];
  notes: string[];
  prices: PriceBar[] | null;
  priceDelta: string | null;
  budget: BudgetImpact | null;
  /** Foreman request sent without login: who to call, and photos to view. */
  site?: { name: string; phone: string; requestId: string; photoCount: number };
  /** Accounting expense: its proof file, previewed in the detail panel. */
  proof?: { expenseId: string; fileName: string; mimeType: string };
  /** Labor expense: workers, per worker, previous period, plan if approved (image 10). */
  labor?: LaborDecision | null;
  /** Approve/return target. Null for estimates (reviewed on the project page). */
  target: { id: string; version: number } | null;
  openHref: string;
  openLabel: string;
};

export type ProjectBudget = { baselineCents: Cents; baselineLabel: string; usedCents: Cents };

export type DecisionContext = {
  now: number;
  project: (id: string) => ProjectRow | undefined;
  budget: (projectId: string) => ProjectBudget;
  personName: (id: string | null) => string;
  estimateLine: (id: string | null) => EstimateItemRow | undefined;
  /** Quantity already taken on an estimate line by other live requests. */
  lineTaken: (lineId: string, exceptRequestId: string) => number;
};

const h = (value: number | string | null | undefined) => Math.round(Number(value ?? 0) * 100);
const pct = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0);
const signed = (value: number, digits = 1) => `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(digits)}%`;

export function ageText(since: string, now: number) {
  const minutes = Math.max(0, Math.round((now - Date.parse(since)) / 60_000));
  if (minutes < 60) return `${Math.max(1, minutes)} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.round(hours / 24);
  return `${days} ${days === 1 ? "day" : "days"}`;
}

function base(projectId: string, ctx: DecisionContext) {
  const project = ctx.project(projectId);
  return { projectId, projectName: project?.name ?? "Project", projectActive: project?.status === "active" };
}

export function priceDecision(order: OrderWithDeliveries, request: RequestWithOrders, ctx: DecisionContext): DecisionItem {
  const last = lastApprovedPrice({ ...request, orders: request.orders.filter((entry) => entry.id !== order.id) });
  const quote = toCents(order.unit_price);
  const estimate = request.estimated_unit_cost === null ? null : toCents(request.estimated_unit_cost);
  const reasons = order.approval_reasons;
  const vsEstimate = estimate ? signed(pct(quote - estimate, estimate)) : null;

  let flag: Flag = { label: "Needs approval", tone: "warning" };
  if (reasons.includes("higher_price") && last !== null) flag = { label: `+${formatPeso(quote - toCents(last))} vs last price`, tone: "danger" };
  else if (reasons.includes("over_balance")) flag = { label: "More than approved qty", tone: "danger" };
  else if (reasons.includes("first_price")) flag = { label: vsEstimate ? `First price · ${vsEstimate} vs estimate` : "First price", tone: "warning" };

  const why = [
    reasons.includes("first_price") ? "This is the first price on this request." : null,
    reasons.includes("higher_price") ? "The unit price is higher than the last price you approved on this request." : null,
    reasons.includes("over_balance") ? "The quantity is more than the approved balance." : null,
  ].filter(Boolean).join(" ");

  const prices: PriceBar[] = [
    ...(estimate !== null ? [{ label: "Estimate unit cost", cents: estimate, highlight: false }] : []),
    ...(last !== null ? [{ label: "Last approved", cents: toCents(last), highlight: false }] : []),
    { label: "This quote", cents: quote, highlight: true },
  ];
  const delta = [
    last !== null ? `${quote >= toCents(last) ? "+" : "−"}${formatPeso(Math.abs(quote - toCents(last)))} (${signed(pct(quote - toCents(last), toCents(last))).slice(1)}) vs last approved` : null,
    vsEstimate ? `${vsEstimate} vs estimate` : null,
  ].filter(Boolean).join(" · ");
  const total = toCents(order.total_price);
  const ctxBase = base(request.project_id, ctx);

  return {
    key: `price-${order.id}`,
    kind: "price",
    kindLabel: "Order price",
    ...ctxBase,
    title: `${request.item_name} — ${formatQuantity(order.quantity)} ${request.unit}`,
    meta: `${ctxBase.projectName} · Order #${order.order_no} · ${ctx.personName(order.purchaser_id)}`,
    amountCents: total,
    approx: false,
    flag,
    waitingSince: order.updated_at,
    ageText: ageText(order.updated_at, ctx.now),
    why: why || "The purchaser sent this price for approval.",
    summary: `${formatPeso(quote)} each${estimate !== null ? ` · estimate ${formatPeso(estimate)} (${vsEstimate})` : ""}`,
    facts: [
      { label: "Supplier", value: order.supplier_name },
      { label: "Quotation", value: order.quotation_ref },
      { label: "Quantity", value: `${formatQuantity(order.quantity)} ${request.unit}` },
      { label: "Total", value: formatPeso(total) },
    ],
    notes: [order.notes ? `Purchaser: ${order.notes}` : ""].filter(Boolean),
    prices,
    priceDelta: delta || null,
    budget: { ...ctx.budget(request.project_id), thisCents: total },
    target: { id: order.id, version: order.version },
    openHref: `/projects/${request.project_id}?tab=purchases`,
    openLabel: `Open request #${request.request_no}`,
  };
}

export function requestDecision(request: RequestWithOrders, ctx: DecisionContext): DecisionItem {
  const line = ctx.estimateLine(request.estimate_item_id);
  const taken = line ? ctx.lineTaken(line.id, request.id) : 0;
  const left = line ? Math.max(0, (h(line.quantity) - h(taken)) / 100) : null;
  const over = left !== null ? (h(request.quantity) - h(left)) / 100 : 0;
  const unitCents = request.estimated_unit_cost === null ? null : toCents(request.estimated_unit_cost);
  const amount = unitCents === null ? null : lineTotalCents(h(request.quantity), unitCents);

  let flag: Flag = { label: "Within estimate", tone: "success" };
  if (!request.estimate_item_id) flag = { label: "Unplanned", tone: "warning" };
  else if (request.above_estimate || over > 0) flag = { label: `Above estimate by ${formatQuantity(Math.max(over, 0))} ${request.unit}`, tone: "danger" };

  const why = !request.estimate_item_id
    ? "It is not on the approved estimate."
    : flag.tone === "danger" ? "It asks for more than is left on the estimate line." : "New purchase request, within the estimate.";
  const priority = PRIORITY_FLAG[request.priority];
  const urgentNote = request.priority === "urgent" ? " Marked urgent by the requester." : request.priority === "high" ? " Marked high priority by the requester." : "";
  const ctxBase = base(request.project_id, ctx);

  return {
    key: `request-${request.id}`,
    kind: "request",
    kindLabel: "Purchase request",
    ...ctxBase,
    title: `${request.item_name} — ${formatQuantity(request.quantity)} ${request.unit}`,
    meta: `${ctxBase.projectName} · #${request.request_no} · ${requesterLabel(request, ctx.personName)}`,
    site: request.source === "site"
      ? { name: request.requester_name ?? "Site", phone: request.requester_phone ?? "", requestId: request.id, photoCount: request.photo_count }
      : undefined,
    amountCents: amount,
    approx: true,
    flag,
    priority,
    waitingSince: request.updated_at,
    ageText: ageText(request.updated_at, ctx.now),
    why: why + urgentNote,
    summary: line
      ? `Planned ${formatQuantity(line.quantity)} ${line.unit} · ${formatQuantity(taken)} already requested`
      : "Not on the estimate",
    facts: [
      ...(line ? [
        { label: "Planned", value: `${formatQuantity(line.quantity)} ${line.unit}` },
        { label: "Already requested", value: `${formatQuantity(taken)} ${line.unit}` },
      ] : []),
      { label: "This request", value: `${formatQuantity(request.quantity)} ${request.unit}` },
      { label: "Estimate unit cost", value: unitCents === null ? "—" : formatPeso(unitCents) },
      { label: "Needed by", value: formatDate(request.needed_by) },
      { label: "Priority", value: PRIORITY_TEXT[request.priority] ?? request.priority },
    ],
    notes: [
      request.above_estimate_reason ? `Reason: ${request.above_estimate_reason}` : "",
      request.notes ? `Note: ${request.notes}` : "",
    ].filter(Boolean),
    prices: null,
    priceDelta: null,
    budget: amount === null ? null : { ...ctx.budget(request.project_id), thisCents: amount },
    target: { id: request.id, version: request.version },
    openHref: `/projects/${request.project_id}?tab=purchases`,
    openLabel: `Open request #${request.request_no}`,
  };
}

/**
 * A submitted estimate. The big number is the contract price (what the client pays); the cost
 * budget and margin are in the facts. The budget ceiling is the maximum contract price (D-082).
 */
export function estimateDecision(estimate: EstimateRow & { boq: PendingBoq }, ctx: DecisionContext): DecisionItem {
  const project = ctx.project(estimate.project_id);
  const ceiling = toCents(project?.budget_ceiling ?? 0);
  const money = estimateMoney(estimate, { mode: project?.vat_mode ?? "exclusive", rate: Number(project?.vat_rate ?? 12) });
  const total = money.contractCents;
  const share = Math.round(pct(total, ceiling));
  const since = estimate.submitted_at ?? estimate.updated_at;
  const ctxBase = base(estimate.project_id, ctx);

  return {
    key: `estimate-${estimate.id}`,
    kind: "estimate",
    kindLabel: "Estimate",
    ...ctxBase,
    projectActive: true,
    title: `${ctxBase.projectName} — estimate (contract price)`,
    meta: `${ctxBase.projectName} · ${ctx.personName(estimate.created_by)}`,
    amountCents: total,
    approx: false,
    flag: { label: `${share}% of budget ceiling`, tone: share > 100 ? "danger" : share >= 90 ? "warning" : "success" },
    waitingSince: since,
    ageText: ageText(since, ctx.now),
    why: share > 100 ? "The contract price is above the budget ceiling." : "The estimate engineer submitted it for your review.",
    summary: `Contract price · cost budget ${formatPeso(money.costBudgetCents)} · margin ${money.marginPct}%`,
    facts: [
      { label: "Contract price", value: formatPeso(total) },
      { label: "Cost budget", value: formatPeso(money.costBudgetCents) },
      { label: "Margin", value: `${formatPeso(money.marginCents)} · ${money.marginPct}%` },
      { label: "Budget ceiling", value: formatPeso(ceiling) },
      { label: "Share of ceiling", value: `${share}%` },
      { label: "Submitted", value: since ? formatDate(since.slice(0, 10)) : "—" },
    ],
    notes: estimate.notes ? [`Note: ${estimate.notes}`] : [],
    prices: null,
    priceDelta: null,
    budget: null,
    target: null,
    openHref: `/projects/${estimate.project_id}?tab=estimate`,
    openLabel: "Review the estimate",
  };
}

/** Planned vs already used on the estimate lines an expense is tied to (approved expenses + orders). */
export type LinePlan = { plannedCents: Cents; usedCents: Cents };

export function expenseDecision(
  expense: ExpenseWithAllocations,
  ctx: DecisionContext & {
    lookup: LineLookup;
    linePlan: (lineId: string) => LinePlan | null;
    labor: (expense: ExpenseWithAllocations) => LaborDecision | null;
  },
): DecisionItem {
  const overhead = !expense.project_id;
  const ctxBase = overhead
    ? { projectId: "", projectName: "Operating expenses", projectActive: true }
    : { ...base(expense.project_id!, ctx), projectActive: true };
  const amount = toCents(expense.amount);

  // Over plan: what this expense would add on each line, beyond what is left of the plan.
  let overCents = 0;
  for (const allocation of expense.allocations) {
    if (!allocation.estimate_item_id) continue;
    const plan = ctx.linePlan(allocation.estimate_item_id);
    if (!plan) continue;
    const left = plan.plannedCents - plan.usedCents;
    overCents += Math.max(0, toCents(allocation.amount) - Math.max(0, left));
  }
  const scopeOnly = expense.allocations.length > 0 && expense.allocations.every((allocation) => !allocation.estimate_item_id);
  const flag: Flag = overhead
    ? { label: "Operating expense", tone: "neutral" }
    : overCents > 0 ? { label: `Over plan by ${formatPeso(overCents)}`, tone: "warning" }
    : scopeOnly ? { label: "Whole scope", tone: "info" }
    : { label: "Within plan", tone: "success" };
  const period = periodText(expense);
  const since = expense.submitted_at;

  return {
    key: `expense-${expense.id}`,
    kind: "expense",
    kindLabel: overhead ? "Overhead expense" : "Project expense",
    ...ctxBase,
    title: expenseTitle(expense),
    meta: `${ctxBase.projectName} · Expense #${expense.expense_no} · ${ctx.personName(expense.created_by)}`,
    amountCents: amount,
    approx: false,
    flag,
    waitingSince: since,
    ageText: ageText(since, ctx.now),
    why: overCents > 0
      ? `Accounting added this ${CATEGORY_LABELS[expense.category].toLowerCase()} expense. It goes over the planned amount on its line by ${formatPeso(overCents)}.`
      : `Accounting added this expense. It counts in cost tracking only after you approve it.`,
    summary: overhead ? CATEGORY_LABELS[expense.category] : allocationText(expense, ctx.lookup),
    facts: [
      { label: "Category", value: CATEGORY_LABELS[expense.category] },
      { label: "Amount", value: formatPeso(amount) },
      ...(period ? [{ label: expense.category === "labor" ? "Payroll period" : "Period", value: period }] : []),
      { label: "Date paid", value: formatDate(expense.expense_date) },
      ...(expense.reference_no ? [{ label: "Reference", value: expense.reference_no }] : []),
      ...(expense.payee ? [{ label: "Paid to", value: expense.payee }] : []),
      ...(overhead ? [] : expense.allocations.map((allocation) => ({
        label: allocation.estimate_item_id ? ctx.lookup.lineLabel(allocation.estimate_item_id) ?? "Estimate line" : "Whole scope",
        value: allocation.estimate_item_id
          ? `${formatPeso(toCents(allocation.amount))}${(() => {
            const plan = ctx.linePlan(allocation.estimate_item_id!);
            return plan ? ` · left before this ${formatPeso(plan.plannedCents - plan.usedCents)}` : "";
          })()}`
          : `${ctx.lookup.scopeLabel(allocation.boq_item_id) ?? ""} · ${formatPeso(toCents(allocation.amount))}`,
      }))),
    ],
    notes: [expense.description ? `What: ${expense.description}` : "", expense.notes ? `Note: ${expense.notes}` : ""].filter(Boolean),
    prices: null,
    priceDelta: null,
    budget: overhead ? null : { ...ctx.budget(expense.project_id!), thisCents: amount },
    proof: { expenseId: expense.id, fileName: expense.proof_file_name, mimeType: expense.proof_mime_type },
    labor: ctx.labor(expense),
    target: { id: expense.id, version: expense.version },
    openHref: overhead ? "/accounting/overhead" : `/projects/${expense.project_id}?tab=expenses`,
    openLabel: overhead ? "Open operating expenses" : "Open the project's expenses",
  };
}
