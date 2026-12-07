import "server-only";
import { createClient } from "@/lib/supabase/server";
import { toCents, type Cents } from "@/lib/money";
import { getProjectList } from "@/features/projects/server/getProjects";
import { buildEstimatorHome, type EstimatorOpenEstimate } from "@/features/projects/utils/estimatorHome";

/** Data for the estimator's "My estimates" page (D-071), read through RLS. */
export async function getEstimatorHome(userId: string) {
  const supabase = await createClient();
  const projects = (await getProjectList()).filter((project) => project.estimate_engineer_id === userId);
  const ids = projects.map((project) => project.id);
  const approvedIds = projects.map((project) => project.approved_estimate_id).filter((id): id is string => Boolean(id));

  const [{ data: open }, { data: approved }] = await Promise.all([
    ids.length
      ? supabase.from("estimates").select("project_id, status, total, submitted_at, return_reason, updated_at")
          .in("project_id", ids).in("status", ["draft", "submitted", "returned"]).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    approvedIds.length ? supabase.from("estimates").select("project_id, total").in("id", approvedIds) : Promise.resolve({ data: [] }),
  ]);

  return buildEstimatorHome({
    userId,
    projects,
    openEstimates: (open ?? []) as EstimatorOpenEstimate[],
    approvedTotals: new Map<string, Cents>((approved ?? []).map((row) => [row.project_id, toCents(row.total)])),
  });
}
