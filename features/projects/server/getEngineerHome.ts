import "server-only";
import { createClient } from "@/lib/supabase/server";
import { manilaToday } from "@/lib/dates";
import { toCents, type Cents } from "@/lib/money";
import { getProjectList } from "@/features/projects/server/getProjects";
import { getPurchaseRequests } from "@/features/purchasing/server/getPurchaseQueues";
import { buildEngineerHome, type OpenEstimate } from "@/features/projects/utils/engineerHome";
import { getOpenSiteRequests } from "@/features/site-requests/server/getSiteRequests";

/** Data for the engineer's "My projects" page, read through RLS. */
export async function getEngineerHome(userId: string) {
  const supabase = await createClient();
  const [projects, { requests }] = await Promise.all([getProjectList(), getPurchaseRequests()]);
  const ids = projects.map((project) => project.id);
  const approvedIds = projects.map((project) => project.approved_estimate_id).filter((id): id is string => Boolean(id));

  const siteIds = projects.filter((project) => project.site_engineer_id === userId && project.status === "active").map((project) => project.id);
  const [{ data: approved }, { data: open }, { data: updates }, siteRequests] = await Promise.all([
    approvedIds.length ? supabase.from("estimates").select("project_id, total").in("id", approvedIds) : Promise.resolve({ data: [] }),
    ids.length
      ? supabase.from("estimates").select("project_id, status, total, submitted_at, return_reason")
          .in("project_id", ids).in("status", ["draft", "submitted", "returned"]).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    ids.length
      ? supabase.from("progress_updates").select("project_id, progress_date, overall_percent")
          .in("project_id", ids).is("voided_at", null).order("progress_date", { ascending: false }).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    getOpenSiteRequests(siteIds),
  ]);

  const lastUpdate = new Map<string, { date: string; percent: number }>();
  for (const row of updates ?? []) {
    if (!lastUpdate.has(row.project_id)) lastUpdate.set(row.project_id, { date: row.progress_date, percent: Number(row.overall_percent) });
  }

  return buildEngineerHome({
    userId,
    today: manilaToday(),
    now: Date.now(),
    projects,
    requests,
    baselines: new Map<string, Cents>((approved ?? []).map((row) => [row.project_id, toCents(row.total)])),
    openEstimates: (open ?? []) as OpenEstimate[],
    lastUpdate,
    siteRequests,
  });
}
