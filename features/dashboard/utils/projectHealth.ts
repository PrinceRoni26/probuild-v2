import { formatPeso, lineTotalCents, toCents, type Cents } from "@/lib/money";
import { requestCostBuckets } from "@/features/costs/utils/costSummary";
import { deliveredQuantity, outstandingOnOrder } from "@/features/purchasing/utils/purchaseStatus";
import type { ProjectBudget } from "@/features/dashboard/utils/decisions";
import type { ExpenseWithAllocations, OrderWithDeliveries, ProjectStatus, RequestWithOrders } from "@/types/app";

export type HealthRow = {
  id: string;
  name: string;
  status: ProjectStatus;
  estimateText: string;
  spentPct: number | null;
  /** Money spent (Cost tracking's "actual") and the cost budget it is measured against. */
  spentCents: Cents;
  baselineCents: Cents | null;
  progressPct: number | null;
  openPurchases: number;
  late: number;
  watch: { text: string; tone: "danger" | "success" | "muted" };
  spendingAhead: boolean;
};

export type LateDelivery = { projectId: string; itemName: string; days: number };

export type DashboardStats = {
  waiting: number;
  oldestAge: string | null;
  active: number;
  planning: number;
  onHold: number;
  arrivingCents: Cents;
  arrivingOrders: number;
  late: LateDelivery[];
};

type ProjectInput = {
  id: string;
  name: string;
  status: ProjectStatus;
  budget_ceiling: number;
  latestProgress: number | null;
};

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / 86_400_000);

/** Ordered (PO or payment) and still arriving after the request's needed-by date. */
export function lateDeliveries(requests: RequestWithOrders[], today: string): LateDelivery[] {
  return requests.flatMap((request) =>
    request.orders
      .filter((order) => order.status === "issued" && !order.closed_short && outstandingOnOrder(order) > 0 && request.needed_by < today)
      .map(() => ({ projectId: request.project_id, itemName: request.item_name, days: daysBetween(request.needed_by, today) })),
  ).sort((a, b) => b.days - a.days);
}

function undeliveredCents(order: OrderWithDeliveries) {
  const delivered = lineTotalCents(Math.round(deliveredQuantity(order) * 100), toCents(order.unit_price));
  return Math.max(0, toCents(order.total_price) - delivered);
}

/** Money used on a project (delivered + committed) against its approved estimate, or the ceiling when none is approved. */
export function projectBudget(project: ProjectInput, baselineCents: Cents | null, requests: RequestWithOrders[]): ProjectBudget {
  const used = requests
    .filter((request) => request.project_id === project.id)
    .reduce((sum, request) => {
      const buckets = requestCostBuckets(request);
      return sum + buckets.actualCents + buckets.committedCents;
    }, 0);
  return baselineCents
    ? { baselineCents, baselineLabel: "cost budget", usedCents: used }
    : { baselineCents: toCents(project.budget_ceiling), baselineLabel: "budget ceiling", usedCents: used };
}

export function healthRows(
  projects: ProjectInput[],
  baselines: Map<string, Cents>,
  requests: RequestWithOrders[],
  late: LateDelivery[],
  pendingEstimateProjects: Set<string>,
  /** Approved expenses of these projects: they count as spent, like Cost tracking (D-120). */
  expenses: ExpenseWithAllocations[] = [],
): HealthRow[] {
  return projects
    .filter((project) => ["planning", "active", "on_hold"].includes(project.status))
    .map((project) => {
      const own = requests.filter((request) => request.project_id === project.id);
      const baseline = baselines.get(project.id) ?? null;
      const actual = own.reduce((sum, request) => sum + requestCostBuckets(request).actualCents, 0)
        + expenses.filter((expense) => expense.project_id === project.id && expense.status === "approved")
          .reduce((sum, expense) => sum + expense.allocations.reduce((total, allocation) => total + toCents(allocation.amount), 0), 0);
      const spentPct = baseline ? Math.round((actual / baseline) * 100) : null;
      const progressPct = project.latestProgress === null ? null : Math.round(project.latestProgress);
      const lateCount = late.filter((entry) => entry.projectId === project.id).length;
      const gap = spentPct !== null && progressPct !== null ? spentPct - progressPct : 0;
      const spendingAhead = project.status === "active" && gap >= 5;

      let watch: HealthRow["watch"] = { text: "On track", tone: "success" };
      if (project.status === "planning") {
        watch = pendingEstimateProjects.has(project.id)
          ? { text: "Approve the estimate to activate", tone: "muted" }
          : { text: "Estimate being prepared", tone: "muted" };
      } else if (project.status === "on_hold") watch = { text: "On hold", tone: "muted" };
      else if (spendingAhead) watch = { text: `Spending ahead of work by ${gap}%`, tone: "danger" };
      else if (lateCount > 0) watch = { text: `${lateCount} late ${lateCount === 1 ? "delivery" : "deliveries"}`, tone: "danger" };

      return {
        id: project.id,
        name: project.name,
        status: project.status,
        estimateText: baseline ? `Estimate ${formatPeso(baseline)}` : pendingEstimateProjects.has(project.id) ? "Estimate waiting for you" : "No approved estimate",
        spentPct,
        spentCents: actual,
        baselineCents: baseline,
        progressPct,
        openPurchases: own.filter((request) => request.status === "submitted" || request.status === "approved").length,
        late: lateCount,
        watch,
        spendingAhead,
      };
    });
}

export function dashboardStats(
  projects: ProjectInput[],
  requests: RequestWithOrders[],
  late: LateDelivery[],
  waiting: { count: number; oldestAge: string | null },
): DashboardStats {
  const paid = requests.flatMap((request) => request.orders).filter((order) => order.status === "issued" && !order.closed_short);
  const count = (status: ProjectStatus) => projects.filter((project) => project.status === status).length;
  return {
    waiting: waiting.count,
    oldestAge: waiting.oldestAge,
    active: count("active"),
    planning: count("planning"),
    onHold: count("on_hold"),
    arrivingCents: paid.reduce((sum, order) => sum + undeliveredCents(order), 0),
    arrivingOrders: paid.filter((order) => outstandingOnOrder(order) > 0).length,
    late,
  };
}
