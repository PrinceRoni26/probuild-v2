import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/types/database";

let client: ReturnType<typeof createBrowserClient<Database>> | null = null;

/**
 * Browser client, ONLY for live notifications (Realtime + RLS-checked reads of the
 * caller's own notifications and public site events) and for sending a document to a
 * one-time Storage upload link the server issued (D-135). Every table write still goes
 * through a server action → RPC.
 */
export function getBrowserClient() {
  client ??= createBrowserClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  return client;
}
