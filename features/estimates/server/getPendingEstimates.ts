import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { EstimateRow } from "@/types/app";

/** BOQ item totals, enough to work out the contract price (D-082). */
export type PendingBoq = { item_no: string; scope: string; quantity: number; unit: string; lines: { line_total: number }[] }[];

/** Submitted estimates waiting for CEO review, with their project name and BOQ totals. */
export async function getPendingEstimates(): Promise<(EstimateRow & { projectName: string; boq: PendingBoq })[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("estimates")
    .select("*, project:projects!estimates_project_id_fkey(name), boq:estimate_boq_items(item_no, scope, quantity, unit, lines:estimate_items(line_total))")
    .eq("status", "submitted")
    .order("submitted_at");
  if (error) throw new Error(`Failed to load estimates. ${error.message}`);
  return (data ?? []).map(({ project, boq, ...estimate }) => ({
    ...estimate,
    boq: (boq ?? []) as PendingBoq,
    projectName: (project as { name: string } | null)?.name ?? "Project",
  }));
}
