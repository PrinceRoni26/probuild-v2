import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ROLE_HOME, type AppRole } from "@/lib/auth/routeAccess";

export type SessionProfile = {
  id: string;
  username: string;
  full_name: string;
  role: AppRole;
};

export type Session = { userId: string; profile: SessionProfile };

/** Current signed-in, active user (read once per request). */
export const getSession = cache(async (): Promise<Session | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, full_name, role, is_active")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile || !profile.is_active) return null;
  return {
    userId: user.id,
    profile: { id: profile.id, username: profile.username, full_name: profile.full_name, role: profile.role },
  };
});

/** Page guard (defense in depth behind proxy.ts). */
export async function requireRole(...roles: AppRole[]): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/auth/login");
  if (roles.length > 0 && !roles.includes(session.profile.role)) {
    redirect(ROLE_HOME[session.profile.role]);
  }
  return session;
}
