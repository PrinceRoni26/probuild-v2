"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building, Building2, Calculator, Clock, FileClock, FolderKanban, Home, LayoutDashboard, ListChecks, Menu, ReceiptText, Settings, ShoppingCart,
  Users, Wallet, X,
  type LucideIcon,
} from "lucide-react";
import { SignOutButton } from "@/components/app/SignOutButton";
import { AttentionCount } from "@/components/app/StatusBadge";
import { NAV_GROUPS, type NavGroup, type NavIcon } from "@/lib/auth/routeAccess";
import { cn } from "@/lib/utils";
import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { SHELL_LAYOUT_CSS } from "@/features/shell/components/shellLayout";

const ICONS: Record<NavIcon, LucideIcon> = {
  dashboard: LayoutDashboard,
  projects: FolderKanban,
  catalog: Calculator,
  purchasing: ShoppingCart,
  settings: Settings,
  users: Users,
  payroll: Wallet,
  gmea: Building2,
  home: Home,
  overtime: Clock,
  accounting: ListChecks,
  overhead: Building,
  unpaid: FileClock,
  expenses: ReceiptText,
};

export type SidebarItem = { href: string; label: string; icon: NavIcon; group: NavGroup };

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
}

/** Desktop: fixed deep-teal sidebar. Mobile: top bar with a menu button that opens the same nav. */
export function AppSidebar({
  items,
  badges,
  fullName,
  roleLabel,
  userId,
}: {
  userId: string;
  items: SidebarItem[];
  badges: Record<string, number>;
  fullName: string;
  roleLabel: string;
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const totalWaiting = Object.values(badges).reduce((sum, value) => sum + value, 0);
  // The most specific entry wins (/accounting/overhead is not also "Accounting").
  const current = items
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const activeHref = current?.href;
  const sections = NAV_GROUPS.map((group) => ({
    ...group,
    items: items.filter((item) => item.group === group.id),
  })).filter((section) => section.items.length > 0);

  return (
    <aside className="app-sidebar sticky top-0 z-40 flex w-full max-md:max-h-dvh max-md:overflow-y-auto shrink-0 flex-col bg-sidebar text-sidebar-foreground md:h-screen md:w-60">
      {/* React hoists this into <head> once (D-106). */}
      <style href="app-shell-layout" precedence="high">{SHELL_LAYOUT_CSS}</style>
      <div className="flex items-center gap-3 px-4 py-3 md:px-5 md:py-6">
        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-controls="main-nav"
          className="relative -ml-1 flex size-11 items-center justify-center rounded-lg text-white hover:bg-sidebar-accent/60 focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none md:hidden"
        >
          {menuOpen ? <X aria-hidden className="size-5" /> : <Menu aria-hidden className="size-5" />}
          <span className="sr-only">{menuOpen ? "Close menu" : "Open menu"}</span>
          {!menuOpen && totalWaiting > 0 ? <span aria-hidden className="absolute top-2 right-2 size-2 rounded-full bg-danger" /> : null}
        </button>
        <Image src="/brand/mark-white.png" alt="" width={44} height={32} className="h-7 w-auto md:h-8" priority />
        <div className="shrink-0 leading-tight md:min-w-0 md:flex-1 md:shrink">
          <p className="font-heading text-base font-semibold text-white">ProBuild</p>
          <p className="hidden text-[0.65rem] tracking-[0.18em] text-sidebar-muted uppercase md:block">Prodisenyo Builders</p>
        </div>
        {/* Phones: the page name takes the space between the logo and the bell, cut with … when long. */}
        {current ? <span className="min-w-0 flex-1 truncate text-right text-sm text-sidebar-muted md:hidden">{current.label}</span> : null}
        <NotificationBell userId={userId} />
      </div>

      <div id="main-nav" className={cn("flex-col md:flex md:min-h-0 md:flex-1", menuOpen ? "flex border-t border-sidebar-border pt-2" : "hidden")}>
        <nav aria-label="Main" className="flex flex-col px-3 pb-3 md:min-h-0 md:flex-1 md:overflow-y-auto">
          {sections.map((section, index) => (
            <div
              key={section.id}
              role="group"
              aria-labelledby={section.id === "account" ? undefined : `nav-${section.id}`}
              aria-label={section.id === "account" ? section.label : undefined}
              className={cn(
                "flex flex-col gap-1",
                index > 0 && "mt-3 border-t border-sidebar-border pt-3",
                // Settings sits at the bottom of the sidebar on desktop.
                section.id === "account" && "md:mt-auto",
              )}
            >
              {section.id === "account" ? null : (
                <p id={`nav-${section.id}`} className="px-3 pb-1 text-[0.65rem] font-semibold tracking-[0.16em] text-sidebar-muted uppercase">
                  {section.label}
                </p>
              )}
              {section.items.map((item) => (
                <NavLink
                  key={item.href}
                  item={item}
                  active={activeHref === item.href}
                  waiting={badges[item.href] ?? 0}
                  onNavigate={() => setMenuOpen(false)}
                />
              ))}
            </div>
          ))}
        </nav>

        <div className="border-t border-sidebar-border px-4 py-4">
          <div className="flex items-center gap-3">
            <span aria-hidden className="flex size-9 items-center justify-center rounded-full bg-sidebar-accent text-xs font-semibold text-white">
              {initials(fullName)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">{fullName}</p>
              <p className="text-xs text-sidebar-muted">{roleLabel}</p>
            </div>
          </div>
          <div className="mt-3">
            <SignOutButton className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-sm text-sidebar-muted transition-colors hover:bg-sidebar-accent/60 hover:text-white focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none" />
          </div>
        </div>
      </div>
    </aside>
  );
}

function NavLink({
  item,
  active,
  waiting,
  onNavigate,
}: {
  item: SidebarItem;
  active: boolean;
  waiting: number;
  onNavigate: () => void;
}) {
  const Icon = ICONS[item.icon];
  const [intent, setIntent] = useState(false);
  return (
    <Link
      href={item.href}
      // Load the page in the background on hover or focus, so the click usually finds it ready (D-051).
      prefetch={intent ? true : null}
      onPointerEnter={() => setIntent(true)}
      onFocus={() => setIntent(true)}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm whitespace-nowrap transition-colors duration-150 md:min-h-10",
        "focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none",
        active
          ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-r before:bg-attention"
          : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-white",
      )}
    >
      <Icon aria-hidden className="size-4 shrink-0" />
      <span className="flex-1">{item.label}</span>
      <AttentionCount count={waiting} label={`${waiting} waiting for you`} />
    </Link>
  );
}
