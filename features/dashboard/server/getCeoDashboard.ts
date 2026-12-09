import "server-only";
import { createClient } from "@/lib/supabase/server";
import { manilaToday } from "@/lib/dates";
import { toCents, type Cents } from "@/lib/money";
import { getPeople, getProjectList, personName } from "@/features/projects/server/getProjects";
import { getPendingEstimates } from "@/features/estimates/server/getPendingEstimates";
import { getPurchaseRequests } from "@/features/purchasing/server/getPurchaseQueues";
import {
  ageText, estimateDecision, expenseDecision, priceDecision, priorityRank, requestDecision, type DecisionContext, type DecisionItem, type LinePlan,
} from "@/features/dashboard/utils/decisions";
import { dashboardStats, healthRows, lateDeliveries, projectBudget } from "@/features/dashboard/utils/projectHealth";
import { getExpenses } from "@/features/accounting/server/getExpenses";
import { lineLookup } from "@/features/accounting/utils/expenses";
import { previousLabor } from "@/features/accounting/utils/laborPeriods";
import { getWorkDone } from "@/features/accounting/server/getAccounting";
import { laborDecision } from "@/features/dashboard/utils/laborDecision";
import { requestCostBuckets } from "@/features/costs/utils/costSummary";
import { spendByWeek } from "@/features/dashboard/utils/spendByWeek";
import type { BoqItemWithLines, EstimateItemRow, RequestWithOrders } from "@/types/app";

const LIVE: string[] = ["planning", "active", "on_hold"];

/** Quantity a request takes from its estimate line (closed requests count only what was ordered). */
function quantityTaken(request: RequestWithOrders) {
  if (request.status === "cancelled") return 0;
  if (request.status === "closed") {
    return request.orders.filter((order) => order.status !== "cancelled").reduce((sum, order) => sum + Number(order.quantity), 0);
  }
  return Number(request.quantity);
}

/** Everything the CEO dashboard shows, read through RLS. */
export async function getCeoDashboard() {
  const supabase = await createClient();
  const projects = await getProjectList();
  // Live projects only: finished ones have nothing waiting and would grow every year (D-053).
  const liveIds = projects.filter((project) => LIVE.includes(project.status)).map((project) => project.id);
  const [people, estimates, { requests }, submittedExpenses, approvedExpenses] = await Promise.all([
    getPeople(),
    getPendingEstimates(),
    getPurchaseRequests({ projectIds: liveIds }),
    getExpenses({ statuses: ["submitted"] }),
    getExpenses({ statuses: ["approved"], projectIds: liveIds }),
  ]);
  const expenses = [...submittedExpenses, ...approvedExpenses];
  const waitingExpenses = expenses.filter((expense) => expense.status === "submitted");

  const approvedIds = projects.map((project) => project.approved_estimate_id).filter((id): id is string => Boolean(id));
  const lineIds = [...new Set(requests.filter((r) => r.status === "submitted" && r.estimate_item_id).map((r) => r.estimate_item_id!))];
  // Estimates of projects with expenses waiting, for line names and planned amounts.
  const expenseEstimateIds = [...new Set(waitingExpenses
    .map((expense) => projects.find((project) => project.id === expense.project_id)?.approved_estimate_id)
    .filter((id): id is string => Boolean(id)))];
  const [{ data: approved }, { data: lines }, { data: expenseBoq }] = await Promise.all([
    approvedIds.length ? supabase.from("estimates").select("id, project_id, total").in("id", approvedIds) : Promise.resolve({ data: [] }),
    lineIds.length ? supabase.from("estimate_items").select("*").in("id", lineIds) : Promise.resolve({ data: [] as EstimateItemRow[] }),
    expenseEstimateIds.length
      ? supabase.from("estimate_boq_items").select("*, lines:estimate_items(*)").in("estimate_id", expenseEstimateIds)
      : Promise.resolve({ data: [] }),
  ]);
  const boq = (expenseBoq ?? []) as unknown as BoqItemWithLines[];
  const plannedByLine = new Map(boq.flatMap((item) => (item.lines ?? []).map((line) => [line.id, toCents(line.line_total)] as const)));
  const usedByLine = new Map<string, Cents>();
  const addUsed = (lineId: string, cents: Cents) => usedByLine.set(lineId, (usedByLine.get(lineId) ?? 0) + cents);
  for (const expense of expenses.filter((entry) => entry.status === "approved")) {
    for (const allocation of expense.allocations) if (allocation.estimate_item_id) addUsed(allocation.estimate_item_id, toCents(allocation.amount));
  }
  for (const request of requests) {
    if (!request.estimate_item_id || !plannedByLine.has(request.estimate_item_id)) continue;
    const buckets = requestCostBuckets(request);
    addUsed(request.estimate_item_id, buckets.actualCents + buckets.committedCents);
  }
  const linePlan = (lineId: string): LinePlan | null =>
    plannedByLine.has(lineId) ? { plannedCents: plannedByLine.get(lineId)!, usedCents: usedByLine.get(lineId) ?? 0 } : null;

  const workDone = await getWorkDone([...new Set(waitingExpenses
    .filter((expense) => expense.category === "labor" && expense.project_id).map((expense) => expense.project_id!))]);

  const today = manilaToday();
  const now = Date.now();
  const projectById = new Map(projects.map((project) => [project.id, project]));
  const baselines = new Map<string, Cents>((approved ?? []).map((row) => [row.project_id, toCents(row.total)]));
  const lineById = new Map((lines ?? []).map((line) => [line.id, line as EstimateItemRow]));

  const ctx: DecisionContext = {
    now,
    project: (id) => projectById.get(id),
    budget: (projectId) => {
      const project = projectById.get(projectId);
      return project
        ? projectBudget(project, baselines.get(projectId) ?? null, requests)
        : { baselineCents: 0, baselineLabel: "cost budget", usedCents: 0 };
    },
    personName: (id) => personName(people, id),
    estimateLine: (id) => (id ? lineById.get(id) : undefined),
    lineTaken: (lineId, exceptId) =>
      requests.filter((r) => r.estimate_item_id === lineId && r.id !== exceptId).reduce((sum, r) => sum + quantityTaken(r), 0),
  };

  const decisions: DecisionItem[] = [
    ...requests.flatMap((request) =>
      request.orders.filter((order) => order.status === "price_pending").map((order) => priceDecision(order, request, ctx)),
    ),
    ...requests.filter((request) => request.status === "submitted").map((request) => requestDecision(request, ctx)),
    ...estimates.map((estimate) => estimateDecision(estimate, ctx)),
    ...waitingExpenses.map((expense) => expenseDecision(expense, {
      ...ctx,
      lookup: lineLookup(boq),
      linePlan,
      labor: (entry) => laborDecision(entry, {
        lookup: lineLookup(boq),
        linePlan,
        previous: previousLabor(expenses.filter((other) => other.project_id === entry.project_id), entry),
        workDone: entry.project_id ? workDone.get(entry.project_id) ?? null : null,
      }),
    })),
  ].sort((a, b) => priorityRank(a) - priorityRank(b) || b.waitingSince.localeCompare(a.waitingSince)); // urgent first (D-083), then newest (D-041)

  const late = lateDeliveries(requests, today);
  const oldest = decisions.map((d) => d.waitingSince).sort()[0];
  const stats = dashboardStats(projects, requests, late, { count: decisions.length, oldestAge: oldest ? ageText(oldest, now) : null });
  const health = healthRows(projects, baselines, requests, late, new Set(estimates.map((estimate) => estimate.project_id)), approvedExpenses);
  const weeks = spendByWeek(requests, approvedExpenses, today);

  return { decisions, stats, health, weeks };
}
