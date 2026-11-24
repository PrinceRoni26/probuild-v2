import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { PublicProject, SiteSnapshot } from "@/features/site-requests/types";

/** Public page (no sign-in): active project names only. */
export async function getPublicProjects(): Promise<PublicProject[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_request_projects");
  if (error) {
    console.error("public_request_projects failed", error);
    return [];
  }
  return data ?? [];
}

/** Public page: one active project's material plan and requests (no prices). Null if not active. */
export async function getPublicSnapshot(projectId: string): Promise<SiteSnapshot | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_site_snapshot", { p_project_id: projectId });
  if (error) {
    console.error("public_site_snapshot failed", error);
    return null;
  }
  return (data as unknown as SiteSnapshot | null) ?? null;
}

/** Public page: material names/units for search suggestions (no prices). */
export async function getPublicSuggestions(): Promise<{ name: string; unit: string }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_material_suggestions");
  if (error) {
    console.error("public_material_suggestions failed", error);
    return [];
  }
  return data ?? [];
}
