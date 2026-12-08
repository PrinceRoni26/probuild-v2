"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { authAdmin } from "@/lib/supabase/authAdmin";
import { runAction, throwIfRpcError, UserError } from "@/lib/actionResult";
import { ALL_ROLES, type AppRole } from "@/lib/auth/routeAccess";
import { id, requiredText, version } from "@/lib/validation";

/** Same login domain as actions/auth.ts: people sign in with a username. */
const LOGIN_EMAIL_DOMAIN = "probuild.local";

// "engineer" is a legacy umbrella role (D-054): new accounts pick estimator or site engineer.
const role = z.enum(ALL_ROLES.filter((r) => r !== "engineer") as [AppRole, ...AppRole[]], { message: "Choose a role." });
const password = z.string().min(6, "The password needs at least 6 characters.").max(72, "The password is too long.");
const username = z.string().trim().toLowerCase()
  .min(3, "The username needs at least 3 characters.").max(32, "The username is too long.")
  .regex(/^[a-z0-9._-]+$/, "Use letters, numbers, dots, dashes or underscores only.");

const createSchema = z.object({ username, fullName: requiredText("Full name", 120), role, password });

/** Admin adds an account (D-091): Auth account first, then the RPC checks the admin and audits it. */
export async function createUserAction(input: z.input<typeof createSchema>) {
  return runAction(["admin"], async () => {
    const value = createSchema.parse(input);
    const supabase = await createClient();
    const { data: taken } = await supabase.from("profiles").select("id").eq("username", value.username).maybeSingle();
    if (taken) throw new UserError("That username is already used. Pick another.");
    const { data, error } = await authAdmin().createUser({
      email: `${value.username}@${LOGIN_EMAIL_DOMAIN}`,
      password: value.password,
      email_confirm: true,
      user_metadata: { username: value.username, full_name: value.fullName, role: value.role },
    });
    if (error || !data.user) throw new UserError(error?.message.includes("already") ? "That username is already used. Pick another." : "The account could not be created. Try again.");
    const { error: rpcError } = await supabase.rpc("admin_record_user_created", { p_id: data.user.id });
    if (rpcError) {
      await authAdmin().deleteUser(data.user.id); // undo: never leave an unaudited account
      throwIfRpcError(rpcError);
    }
    return { id: data.user.id };
  });
}

const updateSchema = z.object({ id, version, fullName: requiredText("Full name", 120), role, isActive: z.boolean() });

/** Admin changes name, role or active status. Nothing is deleted. */
export async function updateUserAction(input: z.input<typeof updateSchema>) {
  return runAction(["admin"], async () => {
    const value = updateSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("admin_update_user", {
      p_id: value.id, p_version: value.version, p_full_name: value.fullName, p_role: value.role, p_is_active: value.isActive,
    });
    throwIfRpcError(error);
    // A deactivated person cannot sign in again; reactivating lifts it. (Pages also refuse
    // inactive profiles, so any open session stops working at once.)
    await authAdmin().updateUserById(value.id, { ban_duration: value.isActive ? "none" : "876000h" });
    return null;
  });
}

const resetSchema = z.object({ id, password });

/** Admin sets a new password: the RPC checks the admin and audits, then the password is set. */
export async function resetPasswordAction(input: z.input<typeof resetSchema>) {
  return runAction(["admin"], async () => {
    const value = resetSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("admin_record_password_reset", { p_id: value.id });
    throwIfRpcError(error);
    const { error: authError } = await authAdmin().updateUserById(value.id, { password: value.password });
    if (authError) throw new UserError("The password could not be changed. Try again.");
    return null;
  });
}
