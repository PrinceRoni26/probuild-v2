import type { Database } from "@/types/database";

export type AppRole = Database["public"]["Enums"]["app_role"];

export const ALL_ROLES: readonly AppRole[] = [
  "admin", "ceo", "payroll_manager", "estimator", "site_engineer", "engineer", "purchaser", "gmea", "employee", "accounting",
];

/** Everyone files overtime except the CEO (who approves it) and the admin (D-092). */
export const OVERTIME_ROLES = [
  "estimator", "site_engineer", "engineer", "purchaser", "accounting", "payroll_manager", "gmea", "employee",
] as const satisfies readonly AppRole[];

/**
 * D-054: the engineer job is split. Estimators build estimates; site engineers request
 * items and record deliveries. `engineer` is a legacy role that may do both.
 */
export const ESTIMATOR_ROLES = ["estimator", "engineer"] as const satisfies readonly AppRole[];
export const SITE_ENGINEER_ROLES = ["site_engineer", "engineer"] as const satisfies readonly AppRole[];
export const ENGINEER_ROLES = ["estimator", "site_engineer", "engineer"] as const satisfies readonly AppRole[];

export function isEngineerRole(role: AppRole) {
  return (ENGINEER_ROLES as readonly AppRole[]).includes(role);
}
export function canEstimate(role: AppRole) {
  return (ESTIMATOR_ROLES as readonly AppRole[]).includes(role);
}
export function canRunSite(role: AppRole) {
  return (SITE_ENGINEER_ROLES as readonly AppRole[]).includes(role);
}

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Administrator",
  ceo: "CEO",
  payroll_manager: "Payroll manager",
  estimator: "Estimator",
  site_engineer: "Site engineer",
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
  estimator: "/projects",
  site_engineer: "/projects",
  engineer: "/projects",
  purchaser: "/purchasing",
  gmea: "/gmea-dashboard",
  employee: "/overtime",
  accounting: "/accounting",
};

export type NavIcon =
  | "dashboard" | "projects" | "catalog" | "purchasing" | "settings" | "users" | "payroll" | "gmea" | "home"
  | "accounting" | "overhead" | "unpaid" | "expenses" | "overtime" | "takeoff";

/** Sidebar sections, in display order. Each section is separated by a divider (D-049). */
export const NAV_GROUPS = [
  { id: "main", label: "Main" },
  { id: "costs", label: "Costs" },
  { id: "gmea", label: "GMEA" },
  { id: "account", label: "Account" },
] as const;

export type NavGroup = (typeof NAV_GROUPS)[number]["id"];

export type RouteRule = {
  prefix: string;
  roles: readonly AppRole[];
  /** `hideFor`: roles that may open the route but don't get it in the sidebar. */
  /** `beta`: shows a "Beta" tag next to the label (D-153). */
  nav?: { label: string; icon: NavIcon; group: NavGroup; hideFor?: readonly AppRole[]; beta?: boolean };
};

/**
 * THE central route registry. Every protected route must be listed here;
 * unlisted routes are denied (deny by default). proxy.ts, the sidebar, and
 * page guards all read from this list. Order = sidebar order within each
 * NAV_GROUPS section.
 */
export const ROUTES: readonly RouteRule[] = [
  { prefix: "/dashboard", roles: ["ceo"], nav: { label: "Dashboard", icon: "dashboard", group: "main" } },
  // Accounting (D-045, D-048): Things to do, Unpaid POs, Project expenses, Company overhead.
  // Accounting can still open a project (Purchases, Expenses, Costs tabs) from a link,
  // but Projects is not in its sidebar.
  { prefix: "/accounting", roles: ["accounting"], nav: { label: "Things to Do", icon: "accounting", group: "main" } },
  { prefix: "/accounting/unpaid-pos", roles: ["accounting"], nav: { label: "Unpaid POs", icon: "unpaid", group: "main" } },
  { prefix: "/accounting/expenses", roles: ["accounting"], nav: { label: "Project Expenses", icon: "expenses", group: "main" } },
  { prefix: "/projects", roles: ["ceo", ...ENGINEER_ROLES, "accounting"], nav: { label: "Projects", icon: "projects", group: "main", hideFor: ["accounting"] } },
  // ProPlan (D-153): CEO, estimators and site engineers. highlight and measure on plans. Beta, runs in the browser only.
  { prefix: "/takeoff", roles: ["ceo", ...ENGINEER_ROLES], nav: { label: "ProPlan", icon: "takeoff", group: "main", beta: true } },
  { prefix: "/purchasing", roles: ["purchaser"], nav: { label: "Purchasing", icon: "purchasing", group: "main" } },
  { prefix: "/accounting/overhead", roles: ["accounting", "ceo"], nav: { label: "Operating Expenses", icon: "overhead", group: "main" } },
  { prefix: "/catalog", roles: ["ceo", ...ESTIMATOR_ROLES], nav: { label: "Cost Catalog", icon: "catalog", group: "costs" } },
  { prefix: "/admin", roles: ["admin"], nav: { label: "Users", icon: "users", group: "main" } },
  { prefix: "/payroll", roles: ["payroll_manager"], nav: { label: "Payroll", icon: "payroll", group: "main" } },
  // GMEA workspace (D-043, D-049): GMEA and the CEO both read it inside V2's frame,
  // with the same three entries the old sidebar had.
  { prefix: "/gmea-overview", roles: ["gmea", "ceo"], nav: { label: "GMEA Overview", icon: "gmea", group: "gmea" } },
  { prefix: "/gmea-projects", roles: ["gmea", "ceo"], nav: { label: "GMEA Electronics & Solar", icon: "gmea", group: "gmea" } },
  { prefix: "/gmea-rentals", roles: ["gmea", "ceo"], nav: { label: "GMEA Rentals", icon: "gmea", group: "gmea" } },
  { prefix: "/gmea-dashboard", roles: ["gmea", "ceo"] },
  { prefix: "/gmea-operation-expenses", roles: ["gmea", "ceo"] },
  { prefix: "/gmea", roles: ["gmea", "ceo"] }, // old V2 placeholder; redirects to /gmea-dashboard
  // Overtime requests (D-092): everyone but the admin files; only the CEO approves.
  { prefix: "/overtime", roles: ["ceo", ...OVERTIME_ROLES], nav: { label: "Overtime", icon: "overtime", group: "main" } },
  { prefix: "/home", roles: ["employee"] }, // old placeholder; redirects to /overtime
  { prefix: "/settings", roles: ALL_ROLES, nav: { label: "Settings", icon: "settings", group: "account" } },
];

/** Sign-in pages: signed-in users are sent to their landing page instead. */
export const PUBLIC_PATHS: readonly string[] = ["/auth/login"];

/** Open to everyone, signed in or not (no-login site material requests, D-034; plan takeoff demo, D-152). */
export const OPEN_PATHS: readonly string[] = ["/request", "/demo"];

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
    group: rule.nav!.group,
    beta: rule.nav!.beta ?? false,
  }));
}
