import "server-only";
import { createClient } from "@/lib/supabase/server";
import { manilaToday } from "@/lib/dates";
import { toCents, type Cents } from "@/lib/money";
import { getPeople, getProjectList, personName } from "@/features/projects/server/getProjects";
import { getPendingEstimates } from "@/features/estimates/server/getPendingEstimates";
import { getPurchaseRequests } from "@/features/purchasing/server/getPurchaseQueues";
import {
  ageText, estimateDecision, priceDecision, requestDecision, type DecisionContext, type DecisionItem,
} from "@/features/dashboard/utils/decisions";
import { dashboardStats, healthRows, lateDeliveries, projectBudget } from "@/features/dashboard/utils/projectHealth";
import type { EstimateItemRow, RequestWithOrders } from "@/types/app";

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
  const [projects, people, estimates, { requests }] = await Promise.all([
    getProjectList(),
    getPeople(),
    getPendingEstimates(),
    getPurchaseRequests(),
  ]);

  const approvedIds = projects.map((project) => project.approved_estimate_id).filter((id): id is string => Boolean(id));
  const lineIds = [...new Set(requests.filter((r) => r.status === "submitted" && r.estimate_item_id).map((r) => r.estimate_item_id!))];
  const [{ data: approved }, { data: lines }] = await Promise.all([
    approvedIds.length ? supabase.from("estimates").select("id, project_id, total").in("id", approvedIds) : Promise.resolve({ data: [] }),
    lineIds.length ? supabase.from("estimate_items").select("*").in("id", lineIds) : Promise.resolve({ data: [] as EstimateItemRow[] }),
  ]);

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
        : { baselineCents: 0, baselineLabel: "approved estimate", usedCents: 0 };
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
  ].sort((a, b) => b.waitingSince.localeCompare(a.waitingSince)); // newest first (D-041)

  const late = lateDeliveries(requests, today);
  const oldest = decisions.map((d) => d.waitingSince).sort()[0];
  const stats = dashboardStats(projects, requests, late, { count: decisions.length, oldestAge: oldest ? ageText(oldest, now) : null });
  const health = healthRows(projects, baselines, requests, late, new Set(estimates.map((estimate) => estimate.project_id)));

  return { decisions, stats, health };
}
