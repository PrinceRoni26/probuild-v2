import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { PersonOption, ProjectRow } from "@/types/app";

export type ProjectListItem = ProjectRow & { latestProgress: number | null };

/**
 * Projects visible to the signed-in user (RLS decides), each with its latest progress percent.
 * One round trip (D-111): the latest non-voided update comes embedded with each project.
 */
export async function getProjectList({ includeArchived = false } = {}): Promise<ProjectListItem[]> {
  const supabase = await createClient();
  let query = supabase
    .from("projects")
    .select("*, progress_updates(overall_percent)")
    .is("progress_updates.voided_at", null)
    .order("created_at", { ascending: false })
    .order("progress_date", { referencedTable: "progress_updates", ascending: false })
    .order("created_at", { referencedTable: "progress_updates", ascending: false })
    .limit(1, { referencedTable: "progress_updates" });
  if (!includeArchived) query = query.neq("status", "archived");
  const { data: projects, error } = await query;
  if (error) throw new Error(`Failed to load projects. ${error.message}`);
  return (projects ?? []).map(({ progress_updates: latest, ...project }) => ({
    ...(project as ProjectRow),
    latestProgress: latest?.[0] ? Number(latest[0].overall_percent) : null,
  }));
}

/** Active people for names and pickers. */
export async function getPeople(): Promise<PersonOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, role")
    .eq("is_active", true)
    .order("full_name");
  if (error) throw new Error(`Failed to load people. ${error.message}`);
  return data ?? [];
}

export { personName } from "@/features/projects/utils/people";
