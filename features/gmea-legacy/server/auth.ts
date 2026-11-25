import "server-only";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { ROLE_HOME, type AppRole } from "@/lib/auth/routeAccess";

// Bridge from the old GMEA code's `@/lib/auth` API to V2's session (D-043).
// The old pages and actions call requireRole(...) and read { user, profile }.

export const APP_ROLES = {
  GMEA: "gmea",
  ADMIN: "admin",
  CEO: "ceo",
  PAYROLL_MANAGER: "payroll_manager",
  PURCHASER: "purchaser",
  ENGINEER: "engineer",
  EMPLOYEE: "employee",
} as const satisfies Record<string, AppRole>;

export type GmeaAuth = {
  user: { id: string };
  profile: { id: string; username: string; full_name: string; role: AppRole; is_active: true };
};

/** Signed-in, active user with one of the roles; otherwise redirects like the old app. */
export async function requireRole(roles: AppRole | AppRole[]): Promise<GmeaAuth> {
  const session = await getSession();
  if (!session) redirect("/auth/login");
  const allowed = Array.isArray(roles) ? roles : [roles];
  if (!allowed.includes(session.profile.role)) redirect(ROLE_HOME[session.profile.role]);
  return { user: { id: session.userId }, profile: { ...session.profile, is_active: true } };
}

export async function getCurrentProfile() {
  const session = await getSession();
  return session ? { ...session.profile, is_active: true as const } : null;
}
