import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { PersonOption, ProjectRow } from "@/types/app";

export type ProjectListItem = ProjectRow & { latestProgress: number | null };

/** Projects visible to the signed-in user (RLS decides). */
export async function getProjectList({ includeArchived = false } = {}): Promise<ProjectListItem[]> {
  const supabase = await createClient();
  let query = supabase.from("projects").select("*").order("created_at", { ascending: false });
  if (!includeArchived) query = query.neq("status", "archived");
  const [{ data: projects, error }, { data: progress }] = await Promise.all([
    query,
    supabase
      .from("progress_updates")
      .select("project_id, overall_percent")
      .is("voided_at", null)
      .order("progress_date", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);
  if (error) throw new Error(`Failed to load projects. ${error.message}`);

  const latest = new Map<string, number>();
  for (const row of progress ?? []) {
    if (!latest.has(row.project_id)) latest.set(row.project_id, Number(row.overall_percent));
  }
  return (projects ?? []).map((project) => ({ ...project, latestProgress: latest.get(project.id) ?? null }));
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

export function personName(people: PersonOption[], id: string | null | undefined) {
  if (!id) return "—";
  return people.find((person) => person.id === id)?.full_name ?? "Unknown";
}
