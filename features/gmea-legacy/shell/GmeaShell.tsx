"use client";

// The old ProBuild frame (sidebar, mobile top bar, account card), kept unchanged for
// the GMEA account by owner decision (D-043). V2 has no profile photos, so the account
// card shows initials, as the old frame did for users without a photo.

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, PanelLeftClose, PanelLeftOpen, Settings, X } from "lucide-react-gmea";
import DashboardNavigation from "@/features/gmea-legacy/shell/DashboardNavigation";
import SidebarTooltip from "@/features/gmea-legacy/shell/SidebarTooltip";
import SignOutButton from "@/features/gmea-legacy/components/SignOutButton";
import ProfileAvatar from "@/features/gmea-legacy/components/ProfileAvatar";
import { cn } from "@/features/gmea-legacy/lib/cn";
import type { AppRole } from "@/lib/auth/routeAccess";

const NO_SCROLL_CLASS = "overflow-hidden";

type ProfileCardData = { full_name: string; username: string; role: AppRole };

// The GMEA account's sidebar only lists GMEA pages, so it shows no badge counts
// (the old shell fetched counts for the CEO only).
const NO_COUNTS = { overtime: 0, payrollReports: 0, estimateReviews: 0, gmeaExpenses: 0, gmeaRentalExpenses: 0 };

function formatRoleLabel(role: ProfileCardData["role"] | null): string {
  if (role === "gmea") return "GMEA";
  if (role === "admin") return "Administrator";
  if (role === "ceo") return "Chief Executive Officer";
  if (role === "payroll_manager") return "Payroll Manager";
  if (role === "purchaser") return "Purchaser";
  if (role === "engineer") return "Engineer";
  if (role === "employee") return "Employee";
  return "Signed-in user";
}

export default function GmeaShell({
  children,
  profile,
}: {
  children: React.ReactNode;
  profile: (ProfileCardData & { id: string }) | null;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const sidebarWidth = collapsed ? "72px" : "264px";
  const headerHeight = "69px";
  const settingsActive = pathname === "/settings";

  useEffect(() => {
    const isMobile =
      typeof window !== "undefined" &&
      window.matchMedia("(max-width: 1023px)").matches;

    if (open && isMobile) {
      document.body.classList.add(NO_SCROLL_CLASS);
      document.documentElement.classList.add(NO_SCROLL_CLASS);
    } else {
      document.body.classList.remove(NO_SCROLL_CLASS);
      document.documentElement.classList.remove(NO_SCROLL_CLASS);
    }

    return () => {
      document.body.classList.remove(NO_SCROLL_CLASS);
      document.documentElement.classList.remove(NO_SCROLL_CLASS);
    };
  }, [open]);

  // Close the mobile menu when the route changes (state reset during render).
  const [lastPathname, setLastPathname] = useState(pathname);
  if (lastPathname !== pathname) {
    setLastPathname(pathname);
    setOpen(false);
  }

  useEffect(() => {
    document.body.classList.remove(NO_SCROLL_CLASS);
    document.documentElement.classList.remove(NO_SCROLL_CLASS);
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [pathname]);

  // (The old shell auto-collapsed only on construction pages, which GMEA never opens.)

  return (
    <div className="min-h-screen bg-white">
      <div className="min-h-screen">
        {/* Mobile sidebar overlay */}
        {open && (
          <div
            className="fixed inset-0 z-40 bg-black/30 lg:hidden"
            onClick={() => setOpen(false)}
          />
        )}

        <aside
          className={cn(
            "gmea-legacy fixed left-0 top-0 z-50 flex h-dvh flex-col overflow-visible border-r border-apple-mist bg-white transition-transform duration-300 lg:h-screen lg:translate-x-0",
            open ? "translate-x-0" : "-translate-x-full",
          )}
          style={{
            width: sidebarWidth,
            minWidth: sidebarWidth,
            maxWidth: sidebarWidth,
          }}
        >
          <div
            className="relative flex shrink-0 items-center justify-between border-b border-apple-mist px-5"
            style={{ height: headerHeight }}
          >
            <div className="flex items-center gap-3">
              <BrandLogoMark />

              {!collapsed ? (
                <p className="whitespace-nowrap text-sm font-semibold tracking-[-0.03em] text-apple-charcoal">
                  Prodisenyo ProBuild
                </p>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              <SidebarTooltip
                active
                label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                <button
                  type="button"
                  onClick={() => setCollapsed((current) => !current)}
                  className={cn(
                    "hidden h-8 w-8 items-center justify-center rounded-lg text-apple-smoke transition hover:bg-apple-mist/40 hover:text-apple-charcoal lg:flex",
                    collapsed &&
                      "absolute -right-3 top-[18px] z-10 rounded-full border border-apple-mist bg-white shadow-xs",
                  )}
                  aria-label={
                    collapsed ? "Expand navigation" : "Collapse navigation"
                  }
                >
                  {collapsed ? (
                    <PanelLeftOpen size={16} />
                  ) : (
                    <PanelLeftClose size={16} />
                  )}
                </button>
              </SidebarTooltip>

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-lg border border-apple-mist bg-white text-apple-smoke transition hover:bg-apple-mist/40 hover:text-apple-charcoal lg:hidden"
                aria-label="Close navigation"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <div
            className="sidebar-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-3 pt-5"
            style={{
              WebkitOverflowScrolling: "touch",
              paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 0.75rem)",
            }}
          >
            <DashboardNavigation role={profile?.role ?? null} pathname={pathname} collapsed={collapsed} onNavigate={() => setOpen(false)} notificationCounts={NO_COUNTS} />

            <div className="mt-auto space-y-1 pt-3">
              {!collapsed ? (
                <div className="px-3 pb-2 pt-5">
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-teal-700">
                    Account
                  </p>
                </div>
              ) : null}
              <SidebarTooltip active={collapsed} label="Settings">
                <Link
                  href="/settings"
                  prefetch
                  aria-current={settingsActive ? "page" : undefined}
                  className={cn(
                    "group relative flex h-10 w-full items-center gap-3 rounded-lg border border-apple-mist/60 px-3 text-sm transition-all",
                    collapsed && "justify-center px-2.5",
                    settingsActive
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
                    settingsActive
                      ? collapsed
                        ? "bg-transparent text-white"
                        : "bg-primary text-primary-foreground"
                      : "text-apple-smoke group-hover:text-apple-charcoal",
                  )}
                >
                  <Settings size={15} />
                </div>
                {!collapsed ? (
                  <span className="font-medium">Settings</span>
                ) : null}
                </Link>
              </SidebarTooltip>

              <SidebarTooltip active={collapsed} label="Logout">
                <div className="pt-2">
                  <SignOutButton variant="sidebar" collapsed={collapsed} />
                </div>
              </SidebarTooltip>

              <div className="pt-4">
                <div
                  className={cn(
                    collapsed
                      ? "flex justify-center"
                      : "rounded-2xl border border-apple-mist bg-white p-3 shadow-[0_8px_20px_rgba(7,109,105,0.06)]",
                  )}
                >
                  <div
                    className={cn(
                      "flex items-center gap-3",
                      collapsed && "justify-center",
                    )}
                  >
                    <ProfileAvatar
                      avatarUrl={null}
                      name={profile?.full_name?.trim() || profile?.username}
                      sizeClassName={collapsed ? "h-8 w-8" : "h-10 w-10"}
                      textClassName="text-xs"
                    />
                    {!collapsed ? (
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-apple-charcoal">
                          {profile?.full_name?.trim() ||
                            profile?.username ||
                            "Signed-in user"}
                        </p>
                        <p className="truncate text-xs text-apple-steel">
                          {profile?.username
                            ? ` ${formatRoleLabel(profile.role)}`
                            : "Loading account details..."}
                        </p>
                      </div>
                    ) : null}
                  </div>
                </div>

                {!collapsed ? (
                  <p className="pt-4 text-center text-[11px] text-slate-500">
                    Copyright @2026 Veron Software. <br />
                    All rights reserved.
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </aside>

        <div
          className={cn(
            "min-h-screen transition-[padding] duration-300",
            collapsed ? "lg:pl-[72px]" : "lg:pl-[264px]",
          )}
        >
          {/* Mobile top bar */}
          <div
            className="gmea-legacy sticky top-0 z-30 flex items-center justify-between border-b border-apple-mist bg-white px-4 lg:hidden"
            style={{ height: headerHeight }}
          >
            <div className="flex items-center gap-3">
              <BrandLogoMark />
              <p className="font-semibold tracking-[-0.04em] text-apple-charcoal">
                Prodisenyo ProBuild
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(true)}
            aria-expanded={open}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-apple-mist text-apple-charcoal hover:bg-apple-mist/40"
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>
          </div>

          <main id="main" className="min-h-screen bg-white">
            {/* GMEA pages bring their own old layout; shared V2 pages (Settings) keep V2's spacing. */}
            {pathname.startsWith("/gmea-") ? children : (
              <div className="px-4 py-6 md:px-8 md:py-8"><div className="mx-auto grid max-w-7xl gap-6">{children}</div></div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

function BrandLogoMark() {
  return (
    <span className="relative block h-9 w-9 shrink-0">
      <Image
        src="/prodisenyo-building-mark.png"
        alt="Prodisenyo building mark"
        fill
        sizes="36px"
        className="object-contain"
        priority
      />
    </span>
  );
}
