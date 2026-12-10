import "server-only";
import { createClient } from "@/lib/supabase/server";

/** The estimator's current practice project (D-139), newest first; archived ones are left out. */
export async function getPracticeProject(userId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("projects").select("id, name")
    .eq("is_practice", true).eq("estimate_engineer_id", userId).neq("status", "archived")
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data ?? null;
}
