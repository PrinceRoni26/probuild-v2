"use server";

import { createClient } from "@/lib/supabase/server";
import { runAction, throwIfRpcError } from "@/lib/actionResult";

/** Hides the CEO's "Recently decided" list up to now (D-053). Nothing is deleted. */
export async function clearRecentDecisionsAction() {
  return runAction(["ceo"], async () => {
    const supabase = await createClient();
    const { error } = await supabase.rpc("clear_recent_decisions");
    throwIfRpcError(error);
    return null;
  });
}
