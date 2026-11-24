import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { PublicProject, SiteRequestWithLines } from "@/features/site-requests/types";

/** Open ("new") site requests for these projects, read through RLS. */
export async function getOpenSiteRequests(projectIds: string[]): Promise<SiteRequestWithLines[]> {
  if (projectIds.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("site_requests")
    .select("*, lines:site_request_lines(*), photos:site_request_photos(id, file_name)")
    .in("project_id", projectIds)
    .eq("status", "new")
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Failed to load site requests. ${error.message}`);
  return ((data ?? []) as SiteRequestWithLines[]).map((request) => ({
    ...request,
    lines: [...request.lines].sort((a, b) => a.sort_order - b.sort_order),
  }));
}

/** Public form: active project names only (anon RPC). */
export async function getPublicProjects(): Promise<PublicProject[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_request_projects");
  if (error) {
    console.error("public_request_projects failed", error);
    return [];
  }
  return data ?? [];
}
