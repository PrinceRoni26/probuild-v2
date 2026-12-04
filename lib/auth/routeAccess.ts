import type { Database } from "@/types/database";

export type AppRole = Database["public"]["Enums"]["app_role"];

export const ALL_ROLES: readonly AppRole[] = [
  "admin", "ceo", "payroll_manager", "engineer", "purchaser", "gmea", "employee", "accounting",
];

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Administrator",
  ceo: "CEO",
  payroll_manager: "Payroll manager",
  engineer: "Engineer",
  purchaser: "Purchaser",
  gmea: "GMEA",
  employee: "Employee",
  accounting: "Accounting",
};

/** Landing page after sign-in, and where a role is sent when it opens a route it may not use. */
export const ROLE_HOME: Record<AppRole, string> = {
  admin: "/admin",
  ceo: "/dashboard",
  payroll_manager: "/payroll",
  engineer: "/projects",
  purchaser: "/purchasing",
  gmea: "/gmea-dashboard",
  employee: "/home",
  accounting: "/accounting",
};

export type NavIcon =
  | "dashboard" | "projects" | "catalog" | "purchasing" | "settings" | "users" | "payroll" | "gmea" | "home"
  | "accounting" | "overhead" | "unpaid" | "expenses";

export type RouteRule = {
  prefix: string;
  roles: readonly AppRole[];
  /** `hideFor`: roles that may open the route but don't get it in the sidebar. */
  nav?: { label: string; icon: NavIcon; hideFor?: readonly AppRole[] };
};

/**
 * THE central route registry. Every protected route must be listed here;
 * unlisted routes are denied (deny by default). proxy.ts, the sidebar, and
 * page guards all read from this list. Order = sidebar order.
 */
export const ROUTES: readonly RouteRule[] = [
  { prefix: "/dashboard", roles: ["ceo"], nav: { label: "Dashboard", icon: "dashboard" } },
  // Accounting (D-045, D-048): Things to do, Unpaid POs, Project expenses, Company overhead.
  // Accounting can still open a project (Purchases, Expenses, Costs tabs) from a link,
  // but Projects is not in its sidebar.
  { prefix: "/accounting", roles: ["accounting"], nav: { label: "Things to do", icon: "accounting" } },
  { prefix: "/accounting/unpaid-pos", roles: ["accounting"], nav: { label: "Unpaid POs", icon: "unpaid" } },
  { prefix: "/accounting/expenses", roles: ["accounting"], nav: { label: "Project expenses", icon: "expenses" } },
  { prefix: "/projects", roles: ["ceo", "engineer", "accounting"], nav: { label: "Projects", icon: "projects", hideFor: ["accounting"] } },
  { prefix: "/purchasing", roles: ["purchaser"], nav: { label: "Purchasing", icon: "purchasing" } },
  { prefix: "/accounting/overhead", roles: ["accounting", "ceo"], nav: { label: "Company overhead", icon: "overhead" } },
  { prefix: "/catalog", roles: ["ceo", "engineer"], nav: { label: "Cost catalog", icon: "catalog" } },
  { prefix: "/admin", roles: ["admin"], nav: { label: "Users", icon: "users" } },
  { prefix: "/payroll", roles: ["payroll_manager"], nav: { label: "Payroll", icon: "payroll" } },
  // GMEA workspace (D-043): the GMEA account uses the old frame and its own sidebar;
  // the CEO reads it inside V2's frame, with the same three entries the old CEO sidebar had.
  { prefix: "/gmea-overview", roles: ["gmea", "ceo"], nav: { label: "GMEA overview", icon: "gmea" } },
  { prefix: "/gmea-projects", roles: ["gmea", "ceo"], nav: { label: "GMEA electronics & solar", icon: "gmea" } },
  { prefix: "/gmea-rentals", roles: ["gmea", "ceo"], nav: { label: "GMEA rentals", icon: "gmea" } },
  { prefix: "/gmea-dashboard", roles: ["gmea", "ceo"] },
  { prefix: "/gmea-operation-expenses", roles: ["gmea", "ceo"] },
  { prefix: "/gmea", roles: ["gmea", "ceo"] }, // old V2 placeholder; redirects to /gmea-dashboard
  { prefix: "/home", roles: ["employee"], nav: { label: "Home", icon: "home" } },
  { prefix: "/settings", roles: ALL_ROLES, nav: { label: "Settings", icon: "settings" } },
];

/** Sign-in pages: signed-in users are sent to their landing page instead. */
export const PUBLIC_PATHS: readonly string[] = ["/auth/login"];

/** Open to everyone, signed in or not (no-login site material requests, D-034). */
export const OPEN_PATHS: readonly string[] = ["/request"];

function matches(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isPublicPath(pathname: string) {
  return PUBLIC_PATHS.some((prefix) => matches(pathname, prefix));
}

export function isOpenPath(pathname: string) {
  return OPEN_PATHS.some((prefix) => matches(pathname, prefix));
}

export function findRouteRule(pathname: string): RouteRule | undefined {
  return ROUTES.filter((rule) => matches(pathname, rule.prefix)).sort(
    (a, b) => b.prefix.length - a.prefix.length,
  )[0];
}

export function canAccessPath(role: AppRole, pathname: string) {
  const rule = findRouteRule(pathname);
  return Boolean(rule && rule.roles.includes(role));
}

export function navItemsForRole(role: AppRole) {
  return ROUTES.filter((rule) => rule.nav && rule.roles.includes(role) && !rule.nav.hideFor?.includes(role)).map((rule) => ({
    href: rule.prefix,
    label: rule.nav!.label,
    icon: rule.nav!.icon,
  }));
}
