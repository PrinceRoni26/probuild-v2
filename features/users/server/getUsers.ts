import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { AppRole } from "@/lib/auth/routeAccess";

export type UserItem = {
  id: string; username: string; full_name: string; role: AppRole; is_active: boolean; version: number; created_at: string;
};

/** Every account (profiles are readable by signed-in users), sorted by name. */
export async function getUsers(): Promise<UserItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles")
    .select("id, username, full_name, role, is_active, version, created_at").order("full_name");
  if (error) throw new Error(`Failed to load accounts. ${error.message}`);
  return data ?? [];
}
