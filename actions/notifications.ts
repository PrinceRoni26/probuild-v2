"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { runAction, throwIfRpcError, UserError, type ActionResult } from "@/lib/actionResult";
import { ALL_ROLES } from "@/lib/auth/routeAccess";

export async function markNotificationsReadAction(input: { ids: string[] | null }) {
  return runAction([...ALL_ROLES], async () => {
    const ids = input.ids === null ? null : z.array(z.uuid()).max(200).parse(input.ids);
    const supabase = await createClient();
    // null = mark all read. The SQL accepts null; generated types can't express nullable args.
    const { error } = await supabase.rpc("mark_notifications_read", { p_ids: ids as string[] });
    throwIfRpcError(error);
    return null;
  });
}

const subscriptionSchema = z.object({
  endpoint: z.url().startsWith("https://").max(1000),
  p256dh: z.string().min(10).max(200),
  auth: z.string().min(8).max(100),
  phone: z.string().max(20).optional(),
});

/** Signed-in staff (by account) or a foreman on the public page (by phone). */
export async function savePushSubscriptionAction(input: z.input<typeof subscriptionSchema>): Promise<ActionResult> {
  try {
    const value = subscriptionSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("save_push_subscription", {
      p_endpoint: value.endpoint, p_p256dh: value.p256dh, p_auth: value.auth, p_phone: value.phone ?? "",
    });
    throwIfRpcError(error);
    return { ok: true, data: null };
  } catch (error) {
    if (error instanceof UserError) return { ok: false, error: error.message };
    if (error instanceof z.ZodError) return { ok: false, error: "This browser gave an invalid push subscription." };
    console.error(error);
    return { ok: false, error: "Could not turn on phone alerts. Try again." };
  }
}

export async function deletePushSubscriptionAction(input: { endpoint: string }): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_push_subscription", { p_endpoint: String(input.endpoint).slice(0, 1000) });
  return error ? { ok: false, error: "Could not turn off phone alerts." } : { ok: true, data: null };
}
