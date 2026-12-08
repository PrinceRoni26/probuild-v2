import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { OvertimeRow } from "@/features/overtime/utils/overtime";

export type OvertimeItem = OvertimeRow & { requesterName: string; projectName: string | null };
export type ProjectOption = { id: string; name: string };

/** Overtime the user may see (RLS: own rows; the CEO, Accounting and payroll see all), newest first. */
export async function getOvertime(): Promise<{ items: OvertimeItem[]; projects: ProjectOption[] }> {
  const supabase = await createClient();
  const [{ data: rows, error }, { data: people }, { data: projects }] = await Promise.all([
    supabase.from("overtime_requests").select("*").order("work_date", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("profiles").select("id, full_name"),
    supabase.from("projects").select("id, name, status").order("name"),
  ]);
  if (error) throw new Error(`Failed to load overtime. ${error.message}`);
  const names = new Map((people ?? []).map((person) => [person.id, person.full_name]));
  const projectNames = new Map((projects ?? []).map((project) => [project.id, project.name]));
  return {
    items: (rows ?? []).map((row) => ({
      ...row,
      requesterName: names.get(row.requester_id) ?? "Unknown",
      projectName: row.project_id ? projectNames.get(row.project_id) ?? "Project" : null,
    })),
    projects: (projects ?? []).filter((project) => ["planning", "active", "on_hold"].includes(project.status))
      .map((project) => ({ id: project.id, name: project.name })),
  };
}
