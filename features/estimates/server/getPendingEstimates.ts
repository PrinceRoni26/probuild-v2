import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { EstimateRow } from "@/types/app";

/** Submitted estimates waiting for CEO review, with their project name. */
export async function getPendingEstimates(): Promise<(EstimateRow & { projectName: string })[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("estimates")
    .select("*, project:projects!estimates_project_id_fkey(name)")
    .eq("status", "submitted")
    .order("submitted_at");
  if (error) throw new Error(`Failed to load estimates. ${error.message}`);
  return (data ?? []).map(({ project, ...estimate }) => ({
    ...estimate,
    projectName: (project as { name: string } | null)?.name ?? "Project",
  }));
}
