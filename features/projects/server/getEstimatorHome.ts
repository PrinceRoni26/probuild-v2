import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Cents } from "@/lib/money";
import { getProjectList } from "@/features/projects/server/getProjects";
import { buildEstimatorHome, type EstimatorOpenEstimate } from "@/features/projects/utils/estimatorHome";
import { estimateMoney } from "@/features/estimates/utils/quotation";

const BOQ = "boq:estimate_boq_items(item_no, scope, quantity, unit, lines:estimate_items(line_total))";

/** Data for the estimator's "My estimates" page (D-071), read through RLS. */
export async function getEstimatorHome(userId: string) {
  const supabase = await createClient();
  const projects = (await getProjectList()).filter((project) => project.estimate_engineer_id === userId);
  const ids = projects.map((project) => project.id);
  const approvedIds = projects.map((project) => project.approved_estimate_id).filter((id): id is string => Boolean(id));

  const [{ data: open }, { data: approved }] = await Promise.all([
    ids.length
      ? supabase.from("estimates").select(`*, ${BOQ}`)
          .in("project_id", ids).in("status", ["draft", "submitted", "returned"]).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    approvedIds.length ? supabase.from("estimates").select(`*, ${BOQ}`).in("id", approvedIds) : Promise.resolve({ data: [] }),
  ]);

  // Cards show the contract price (with CP + OCM, less discount): that is what the budget ceiling limits (D-082).
  const contract = (row: Parameters<typeof estimateMoney>[0] & { project_id: string }) => {
    const project = projects.find((entry) => entry.id === row.project_id);
    return estimateMoney(row, { mode: project?.vat_mode ?? "exclusive", rate: Number(project?.vat_rate ?? 12) }).contractCents;
  };
  type Row = Parameters<typeof estimateMoney>[0] & EstimatorOpenEstimate;
  return buildEstimatorHome({
    userId,
    projects,
    openEstimates: ((open ?? []) as Row[]).map((row) => ({ ...row, total: contract(row) / 100 })),
    approvedTotals: new Map<string, Cents>(((approved ?? []) as Row[]).map((row) => [row.project_id, contract(row)])),
  });
}
