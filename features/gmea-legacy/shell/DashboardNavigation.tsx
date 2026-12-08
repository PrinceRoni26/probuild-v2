"use client";
import Link from "next/link";
import type { LucideIcon } from "lucide-react-gmea";
import {
  BadgeDollarSign,
  BarChart3,
  Calculator,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  House,
  LayoutDashboard,
  Users,
  Trash2,
  Upload,
  WalletCards,
  FolderKanban,
  Truck,
} from "lucide-react-gmea";
import type { AppRole } from "@/lib/auth/routeAccess";
import { cn } from "@/features/gmea-legacy/lib/cn";
import SidebarTooltip from "@/features/gmea-legacy/shell/SidebarTooltip";
const PRIMARY_NAV_ITEMS = [
  { href: "/home", label: "Home", icon: House },
  { href: "/upload-attendance", label: "Upload Attendance", icon: Upload },
  { href: "/request-overtime", label: "Request Overtime", icon: Clock3 },
];

const PAYROLL_MANAGER_GENERAL_ITEMS = [
  { href: "/payroll-dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/payroll-workspace", label: "Payroll Workspace", icon: WalletCards },
] as const;

const PAYROLL_MANAGER_REQUEST_ITEMS = [
  { href: "/request-overtime", label: "Request Overtime", icon: Clock3 },
] as const;

const CEO_GENERAL_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
] as const;

const CEO_PAYROLL_ITEMS = [
  {
    href: "/payroll-analytics",
    label: "Payroll Analytics",
    icon: BarChart3,
  },
  {
    href: "/payroll-approvals",
    label: "Payroll Approvals",
    icon: ClipboardCheck,
  },
] as const;

const GMEA_NAV_ITEMS = [
  {
    href: "/gmea-overview",
    label: "Overview Dashboard",
    icon: LayoutDashboard,
  },
  { href: "/gmea-projects", label: "Electronics & Solar", icon: FolderKanban },
  { href: "/gmea-rentals", label: "Rentals", icon: Truck },
] as const;
const CEO_PROJECT_ITEMS = [
  ...GMEA_NAV_ITEMS,
  { href: "/projects", label: "PRODISENYO Projects", icon: FolderKanban },
] as const;

const CEO_REVIEW_ITEMS = [
  {
    href: "/overtime-approvals",
    label: "Overtime Approvals",
    icon: Clock3,
  },
  { href: "/purchase-log", label: "Purchase Log", icon: ClipboardList },
] as const;

const CEO_ADMIN_ITEMS = [
  { href: "/add-user", label: "User Management", icon: Users },
  { href: "/reset-data", label: "Reset Data", icon: Trash2 },
] as const;

const ENGINEER_GENERAL_ITEMS = [
  { href: "/overview", label: "Dashboard", icon: LayoutDashboard },
  { href: "/projects", label: "PRODISENYO Projects", icon: FolderKanban },
] as const;

const ENGINEER_PLANNING_ITEMS = [
  { href: "/cost-estimator", label: "Cost Estimator", icon: Calculator },
] as const;

const ENGINEER_REQUEST_ITEMS = [
  { href: "/request-overtime", label: "Request Overtime", icon: Clock3 },
] as const;

const EMPLOYEE_NAV_ITEMS = [
  { href: "/home", label: "Home", icon: House },
  { href: "/request-overtime", label: "Request Overtime", icon: Clock3 },
] as const;
const PURCHASER_NAV_ITEMS = [
  { href: "/purchaser-dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/purchasing-approvals", label: "Purchasing", icon: BadgeDollarSign },
  { href: "/purchase-log", label: "Purchase Log", icon: ClipboardList },
] as const;

function renderSidebarLink(params: {
  item: {
    href: string;
    label: string;
    icon: LucideIcon;
  };
  pathname: string;
  collapsed: boolean;
  onNavigate: () => void;
  badgeCount?: number;
}) {
  const { item, pathname, collapsed, onNavigate, badgeCount = 0 } = params;
  // Highlight parent items on nested routes too (e.g. /projects/123 → Projects).
  const active =
    pathname === item.href || pathname.startsWith(`${item.href}/`);

  return (
    <SidebarTooltip key={item.href} active={collapsed} label={item.label}>
      <Link
        href={item.href}
        prefetch
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        aria-label={
          badgeCount > 0 ? `${item.label}, ${badgeCount} pending` : undefined
        }
        className={cn(
          "group relative flex h-10 w-full items-center gap-3 rounded-lg border border-apple-mist/60 px-3 text-sm transition-all",
          collapsed && "justify-center px-2.5",
          active
            ? collapsed
              ? "border-brand-700 bg-primary text-primary-foreground shadow-xs"
              : "bg-apple-mist/40 text-apple-charcoal shadow-xs"
            : "text-apple-smoke hover:bg-apple-mist/40 hover:text-apple-charcoal hover:shadow-xs",
        )}
      >
        <div
          className={cn(
            "flex h-7 w-7 items-center justify-center transition-colors",
            collapsed ? "rounded-none" : "rounded-full",
            active
              ? collapsed
                ? "bg-transparent text-white"
                : "bg-primary text-primary-foreground"
              : "text-apple-smoke group-hover:text-apple-charcoal",
          )}
        >
          <item.icon size={15} />
        </div>
        {!collapsed ? (
          <span className="min-w-0 flex-1 font-medium whitespace-nowrap">
            {item.label}
          </span>
        ) : null}
        {badgeCount > 0 ? (
          <span
            className={cn(
              "inline-flex h-6 min-w-[24px] shrink-0 items-center justify-center rounded-full bg-brand-700 px-2 py-0.5 text-[11px] font-bold text-white",
              collapsed ? "absolute -right-1 -top-1" : "ml-1",
            )}
          >
            {badgeCount > 99 ? "99+" : badgeCount}
          </span>
        ) : null}
      </Link>
    </SidebarTooltip>
  );
}

function renderSidebarSectionLabel(params: {
  label: string;
  collapsed: boolean;
}) {
  const { label, collapsed } = params;

  if (collapsed) {
    return null;
  }

  return (
    <div className="px-3 pb-2 pt-5">
      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-teal-700">
        {label}
      </p>
    </div>
  );
}

export default function DashboardNavigation({
  role,
  pathname,
  collapsed,
  onNavigate,
  notificationCounts,
}: {
  role: AppRole | null;
  pathname: string;
  collapsed: boolean;
  onNavigate: () => void;
  notificationCounts: {
    overtime: number;
    payrollReports: number;
    estimateReviews: number;
    gmeaExpenses: number;
    gmeaRentalExpenses: number;
  };
}) {
  const isGmea = role === "gmea",
    isCeo = role === "ceo",
    isAdmin = role === "admin",
    isPayrollManager = role === "payroll_manager",
    isEngineer = role === "engineer",
    isPurchaser = role === "purchaser",
    isEmployee = role === "employee";
  return (
    <nav aria-label="Main navigation" className="space-y-1">
      {(isGmea
        ? GMEA_NAV_ITEMS
        : isCeo
          ? CEO_GENERAL_ITEMS
          : isAdmin
            ? CEO_ADMIN_ITEMS
            : isPayrollManager
              ? PAYROLL_MANAGER_GENERAL_ITEMS
              : isEngineer
                ? ENGINEER_GENERAL_ITEMS
                : isPurchaser
                  ? PURCHASER_NAV_ITEMS
                  : isEmployee
                    ? EMPLOYEE_NAV_ITEMS
                    : PRIMARY_NAV_ITEMS
      ).map((item) =>
        renderSidebarLink({
          item,
          pathname,
          collapsed,
          onNavigate: onNavigate,
        }),
      )}

      {isCeo ? (
        <>
          {renderSidebarSectionLabel({
            label: "Projects",
            collapsed,
          })}
          {CEO_PROJECT_ITEMS.map((item) =>
            renderSidebarLink({
              item,
              pathname,
              collapsed,
              onNavigate: onNavigate,
              badgeCount:
                item.href === "/gmea-rentals"
                  ? notificationCounts.gmeaRentalExpenses
                  : 0,
            }),
          )}

          {renderSidebarSectionLabel({
            label: "Payroll",
            collapsed,
          })}
          {CEO_PAYROLL_ITEMS.map((item) =>
            renderSidebarLink({
              item,
              pathname,
              collapsed,
              onNavigate: onNavigate,
              badgeCount:
                item.href === "/payroll-approvals"
                  ? notificationCounts.payrollReports
                  : 0,
            }),
          )}

          {renderSidebarSectionLabel({
            label: "Reviews",
            collapsed,
          })}
          {CEO_REVIEW_ITEMS.map((item) =>
            renderSidebarLink({
              item,
              pathname,
              collapsed,
              onNavigate: onNavigate,
              badgeCount:
                item.href === "/overtime-approvals"
                  ? notificationCounts.overtime
                  : 0,
            }),
          )}
        </>
      ) : null}

      {isEngineer ? (
        <>
          {renderSidebarSectionLabel({
            label: "Planning",
            collapsed,
          })}
          {ENGINEER_PLANNING_ITEMS.map((item) =>
            renderSidebarLink({
              item,
              pathname,
              collapsed,
              onNavigate: onNavigate,
            }),
          )}

          {renderSidebarSectionLabel({
            label: "Requests",
            collapsed,
          })}
          {ENGINEER_REQUEST_ITEMS.map((item) =>
            renderSidebarLink({
              item,
              pathname,
              collapsed,
              onNavigate: onNavigate,
            }),
          )}
        </>
      ) : null}

      {isPayrollManager ? (
        <>
          {renderSidebarSectionLabel({
            label: "Requests",
            collapsed,
          })}
          {PAYROLL_MANAGER_REQUEST_ITEMS.map((item) =>
            renderSidebarLink({
              item,
              pathname,
              collapsed,
              onNavigate: onNavigate,
            }),
          )}
        </>
      ) : null}
    </nav>
  );
}
