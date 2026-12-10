import "server-only";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";
import { getSession, type Session } from "@/lib/auth/session";
import { schedulePushFlush } from "@/lib/push/sendPush";
import type { AppRole } from "@/lib/auth/routeAccess";

import type { ActionResult } from "@/lib/actionTypes";

export type { ActionResult };

/** An error whose message is safe to show to the user. */
export class UserError extends Error {}

type RpcError = { message: string; code?: string } | null;

/** Turns a Supabase RPC error into a user-facing error. */
export function throwIfRpcError(error: RpcError): void {
  if (!error) return;
  // Messages raised by our RPCs (P0001, 42501, PT409, 28000) are written for users.
  if (!error.code || ["P0001", "42501", "PT409", "28000"].includes(error.code)) {
    throw new UserError(error.message);
  }
  // The database function is missing or older than the app: a migration was not applied.
  if (error.code === "PGRST202" || error.code === "42883") {
    console.error("RPC missing", error);
    throw new UserError("The database needs an update. Run the latest migrations (supabase db push), then try again.");
  }
  if (error.code === "23514" || error.code === "22P02" || error.code === "23502") {
    throw new UserError("Some of the values entered are not valid.");
  }
  console.error("RPC failed", error);
  throw new Error(error.message);
}

/**
 * Wraps a server action: checks the role, runs it, refreshes rendered pages, and
 * returns a typed result instead of throwing to the client.
 */
export async function runAction<T>(
  roles: AppRole[],
  fn: (session: Session) => Promise<T>,
  /** `revalidate: false` for steps that change nothing other pages show (e.g. preparing an upload). */
  { revalidate = true }: { revalidate?: boolean } = {},
): Promise<ActionResult<T>> {
  try {
    const session = await getSession();
    if (!session) throw new UserError("Your session has ended. Sign in again.");
    if (!roles.includes(session.profile.role)) throw new UserError("You are not allowed to do this.");
    const data = await fn(session);
    // Small internal app: refresh every rendered page after a write.
    if (revalidate) revalidatePath("/", "layout");
    schedulePushFlush();
    return { ok: true, data };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof UserError) return { ok: false, error: error.message };
    if (error instanceof ZodError) {
      // One message per top-level input key, matched to the form field with that name.
      const fieldErrors: Record<string, string> = {};
      for (const issue of error.issues) {
        const top = issue.path[0];
        if (typeof top !== "string") continue;
        const full = issue.path.map(String).join(".");
        if (!(full in fieldErrors)) fieldErrors[full] = issue.message; // e.g. "boq.0.lines.1.quantity"
        if (!(top in fieldErrors)) fieldErrors[top] = issue.message;
      }
      return { ok: false, error: error.issues[0]?.message ?? "Check the form and try again.", fieldErrors };
    }
    console.error(error);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}
