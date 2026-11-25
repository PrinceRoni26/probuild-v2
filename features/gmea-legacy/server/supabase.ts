import "server-only";
import { createClient } from "@/lib/supabase/server";

// The old code read with the session client and wrote with the service-role key.
// In V2 both go through the user's session client: reads are filtered by RLS and
// writes call gmea_* RPCs that check the actor with auth.uid() (D-043).
export async function createSupabaseServerClient() {
  return createClient();
}
