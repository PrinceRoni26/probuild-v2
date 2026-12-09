import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_HEADER, decodeSessionHeader } from "@/lib/auth/sessionHeader";
import { createClient } from "@/lib/supabase/server";
import { ROLE_HOME, type AppRole } from "@/lib/auth/routeAccess";

export type SessionProfile = {
  id: string;
  username: string;
  full_name: string;
  role: AppRole;
};

export type Session = { userId: string; profile: SessionProfile };

/**
 * Current signed-in, active user (read once per request). Normally the proxy has already verified it and passed it
 * in a request header (D-111); without that header (a route the proxy skips) it is looked up here.
 */
export const getSession = cache(async (): Promise<Session | null> => {
  const fromProxy = decodeSessionHeader((await headers()).get(SESSION_HEADER));
  if (fromProxy) return fromProxy;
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
