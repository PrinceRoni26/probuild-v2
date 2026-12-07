"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { ALL_ROLES, canAccessPath, ROLE_HOME, type AppRole } from "@/lib/auth/routeAccess";
import { runAction, throwIfRpcError, UserError } from "@/lib/actionResult";

const LOGIN_EMAIL_DOMAIN = "probuild.local";

const signInSchema = z.object({
  username: z.string().trim().toLowerCase().min(1, "Enter your username."),
  password: z.string().min(1, "Enter your password."),
  next: z.string().optional(),
});

export type SignInState = { error: string | null };

export async function signInAction(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const parsed = signInSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
    next: formData.get("next") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { username, password, next } = parsed.data;
  const email = username.includes("@") ? username : `${username}@${LOGIN_EMAIL_DOMAIN}`;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return { error: "Wrong username or password." };

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!profile?.is_active) {
    await supabase.auth.signOut();
    return { error: "This account is inactive. Contact your administrator." };
  }

  const role = profile.role as AppRole;
  const target = next && next.startsWith("/") && canAccessPath(role, next) ? next : ROLE_HOME[role];
  redirect(target);
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/auth/login");
}

const passwordSchema = z.object({
  current: z.string().min(1, "Enter your current password."),
  next: z.string().min(8, "The new password needs at least 8 characters.").max(72, "The new password is too long."),
});

/** Any signed-in user: change own password after confirming the current one. */
export async function changePasswordAction(input: z.input<typeof passwordSchema>) {
  return runAction([...ALL_ROLES], async () => {
    const value = passwordSchema.parse(input);
    if (value.current === value.next) throw new UserError("Choose a password different from the current one.");
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user?.email) throw new UserError("Your session has ended. Sign in again.");
    const check = await supabase.auth.signInWithPassword({ email: user.email, password: value.current });
    if (check.error) throw new UserError("Your current password is not correct.");
    const { error } = await supabase.auth.updateUser({ password: value.next });
    if (error) throw new UserError("Could not change the password. Try a different one.");
    return null;
  });
}

/** Any signed-in user: job title printed under "Prepared by" on quotations (D-059). */
export async function setJobTitleAction(input: { title: string }) {
  return runAction([...ALL_ROLES], async () => {
    const title = z.string().trim().max(80, "Job title must be 80 characters or fewer.").parse(input.title);
    const supabase = await createClient();
    const { error } = await supabase.rpc("set_my_job_title", { p_title: title });
    throwIfRpcError(error);
    return null;
  });
}
