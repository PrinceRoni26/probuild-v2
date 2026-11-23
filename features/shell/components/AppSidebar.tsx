"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2, Calculator, FolderKanban, Home, LayoutDashboard, LogOut, Settings, ShoppingCart, Users, Wallet,
  type LucideIcon,
} from "lucide-react";
import { signOutAction } from "@/actions/auth";
import { AttentionCount } from "@/components/app/StatusBadge";
import type { NavIcon } from "@/lib/auth/routeAccess";
import { cn } from "@/lib/utils";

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
};

export type SidebarItem = { href: string; label: string; icon: NavIcon };

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
}

export function AppSidebar({
  items,
  badges,
  fullName,
  roleLabel,
}: {
  items: SidebarItem[];
  badges: Record<string, number>;
  fullName: string;
  roleLabel: string;
}) {
  const pathname = usePathname();

  return (
    <aside className="flex w-full shrink-0 flex-col bg-sidebar text-sidebar-foreground md:sticky md:top-0 md:h-screen md:w-60">
      <div className="flex items-center gap-3 px-4 py-4 md:px-5 md:py-6">
        <Image src="/brand/mark-white.png" alt="" width={44} height={32} className="h-8 w-auto" priority />
        <div className="leading-tight">
          <p className="font-heading text-base font-semibold text-white">ProBuild</p>
          <p className="text-[0.65rem] tracking-[0.18em] text-sidebar-muted uppercase">Prodisenyo Builders</p>
        </div>
      </div>

      <nav aria-label="Main" className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:overflow-visible">
        {items.map((item) => {
          const Icon = ICONS[item.icon];
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const waiting = badges[item.href] ?? 0;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm whitespace-nowrap transition-colors duration-150",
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
        })}
      </nav>

      <div className="hidden border-t border-sidebar-border px-4 py-4 md:block">
        <div className="flex items-center gap-3">
          <span aria-hidden className="flex size-9 items-center justify-center rounded-full bg-sidebar-accent text-xs font-semibold text-white">
            {initials(fullName)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{fullName}</p>
            <p className="text-xs text-sidebar-muted">{roleLabel}</p>
          </div>
        </div>
        <form action={signOutAction} className="mt-3">
          <button
            type="submit"
            className="flex min-h-9 w-full items-center gap-2 rounded-lg px-3 text-sm text-sidebar-muted transition-colors hover:bg-sidebar-accent/60 hover:text-white focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none"
          >
            <LogOut aria-hidden className="size-4" /> Sign out
          </button>
        </form>
      </div>
    </aside>
  );
}
