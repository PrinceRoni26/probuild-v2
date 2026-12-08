"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/app/StatusBadge";
import { ListPagination, ListToolbar, NoMatches, useListView } from "@/components/app/ListControls";
import { ROLE_LABELS } from "@/lib/auth/routeAccess";
import { cn } from "@/lib/utils";
import { AddUserDialog, EditUserDialog, ResetPasswordDialog } from "@/features/users/components/UserDialogs";
import type { UserItem } from "@/features/users/server/getUsers";

type Open = { kind: "add" } | { kind: "edit"; user: UserItem } | { kind: "password"; user: UserItem } | null;

/** Accounts list for the admin (D-091): search, role and status filters, 10 a page. */
export function UserManager({ users, viewerId }: { users: UserItem[]; viewerId: string }) {
  const [open, setOpen] = useState<Open>(null);
  const view = useListView(users, {
    search: (user) => `${user.full_name} ${user.username}`,
    filters: {
      role: { label: "Role", allLabel: "All roles", value: (user) => user.role, labels: ROLE_LABELS },
      status: { label: "Status", allLabel: "All", value: (user) => (user.is_active ? "active" : "inactive"),
        labels: { active: "Active", inactive: "Deactivated" }, order: ["active", "inactive"] },
    },
  });

  return (
    <section aria-label="Accounts" className="rounded-xl border bg-card shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3">
        <ListToolbar view={view} placeholder="Name or username" />
        <Button onClick={() => setOpen({ kind: "add" })}><Plus aria-hidden /> Add account</Button>
      </div>
      {view.visible.length === 0 ? <div className="px-4 pb-4"><NoMatches view={view} /></div> : (
        <ul className="divide-y border-t">
          {view.pages.pageItems.map((user) => (
            <li key={user.id} className={cn("grid gap-2 px-4 py-3 transition-colors hover:bg-muted/40 md:grid-cols-[minmax(0,1fr)_10rem_auto] md:items-center md:gap-4", !user.is_active && "text-muted-foreground")}>
              <div className="min-w-0">
                <p className="font-medium">{user.full_name}{user.id === viewerId ? <span className="text-xs text-muted-foreground"> (you)</span> : null}</p>
                <p className="text-sm text-muted-foreground">{user.username}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm">{ROLE_LABELS[user.role]}</span>
                {user.is_active ? null : <StatusBadge label="Deactivated" tone="muted" />}
              </div>
              <div className="flex flex-wrap gap-2 md:justify-end">
                <Button size="sm" variant="outline" onClick={() => setOpen({ kind: "edit", user })}>Edit</Button>
                <Button size="sm" variant="ghost" onClick={() => setOpen({ kind: "password", user })}>Reset password</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="px-3"><ListPagination view={view} label="accounts" /></div>
      {open?.kind === "add" ? <AddUserDialog onClose={() => setOpen(null)} /> : null}
      {open?.kind === "edit" ? <EditUserDialog user={open.user} isSelf={open.user.id === viewerId} onClose={() => setOpen(null)} /> : null}
      {open?.kind === "password" ? <ResetPasswordDialog user={open.user} onClose={() => setOpen(null)} /> : null}
    </section>
  );
}
