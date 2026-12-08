import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

/**
 * Service-role access to Supabase Auth accounts (D-091). Use ONLY in actions/users.ts, and only
 * after the admin check: create a sign-in account, set a password, sign a deactivated user out.
 * Never use it to read or write tables: profiles change through the admin_* RPCs.
 */
export function authAdmin() {
  return createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  }).auth.admin;
}
