import "server-only";
import { after } from "next/server";
import webpush from "web-push";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

type PendingPush = {
  id: string; title: string; body: string | null; href: string | null; tag: string;
  subs: { endpoint: string; p256dh: string; auth: string }[];
};

/**
 * Sends browser push for notifications the database triggers just created.
 * Service role is used ONLY to call claim_pending_pushes / delete_push_subscription
 * (D-038); it never reads or writes business tables.
 */
async function flushPushes() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? "mailto:admin@probuild.local", publicKey, privateKey);
  const admin = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await admin.rpc("claim_pending_pushes", { p_limit: 200 });
  if (error) {
    console.error("claim_pending_pushes failed", error);
    return;
  }
  const pending = (data ?? []) as unknown as PendingPush[];
  await Promise.all(pending.flatMap((note) => note.subs.map(async (sub) => {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify({ title: note.title, body: note.body ?? "", href: note.href ?? "/", tag: note.tag }),
        { TTL: 60 * 60, urgency: "high" },
      );
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      // Gone or not found: the browser unsubscribed. Forget it.
      if (status === 404 || status === 410) await admin.rpc("delete_push_subscription", { p_endpoint: sub.endpoint });
      else console.error("web push failed", status);
    }
  })));
}

/** Call after a successful write. Runs once the response is sent, so it never slows the user down. */
export function schedulePushFlush() {
  try {
    after(() => flushPushes().catch((err) => console.error("push flush failed", err)));
  } catch {
    // Outside a request scope (scripts): nothing to schedule.
  }
}
