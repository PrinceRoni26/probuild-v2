"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader, Stat } from "@/components/app/PageHeader";
import { ListPagination, ListToolbar, NoMatches, useListView } from "@/components/app/ListControls";
import { manilaToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { hoursLabel, OVERTIME_STATUS } from "@/features/overtime/utils/overtime";
import { OvertimeDialog } from "@/features/overtime/components/OvertimeDialog";
import { OvertimeRowItem } from "@/features/overtime/components/OvertimeRowItem";
import type { OvertimeItem, ProjectOption } from "@/features/overtime/server/getOvertime";

type Scope = "mine" | "everyone";

/**
 * Overtime (D-092). Filers see and file their own; the CEO approves; Accounting and the payroll
 * manager also see everyone's record. Search, filters and 10 a page (D-089).
 */
export function OvertimePage({ items, projects, viewerId, canFile, isCeo, seesAll }: {
  items: OvertimeItem[]; projects: ProjectOption[]; viewerId: string; canFile: boolean; isCeo: boolean; seesAll: boolean;
}) {
  const [editing, setEditing] = useState<OvertimeItem | "new" | null>(null);
  const [scope, setScope] = useState<Scope>(canFile ? "mine" : "everyone");
  const rows = scope === "mine" ? items.filter((item) => item.requester_id === viewerId) : items;
  const showPerson = scope === "everyone";
  const view = useListView(rows, {
    search: (item) => [item.requesterName, item.reason, item.projectName ?? "", `#${item.request_no}`].join(" "),
    filters: {
      status: { label: "Status", allLabel: "All statuses", value: (item) => item.status,
        labels: Object.fromEntries(Object.entries(OVERTIME_STATUS).map(([key, meta]) => [key, meta.label])), order: Object.keys(OVERTIME_STATUS) },
      ...(showPerson ? { person: { label: "Person", allLabel: "Everyone", value: (item: OvertimeItem) => item.requesterName } } : {}),
      project: { label: "Project", allLabel: "All projects", value: (item) => item.projectName ?? "Office / no project" },
    },
    resetKey: scope,
  });
  const month = manilaToday().slice(0, 7);
  const waiting = rows.filter((item) => item.status === "submitted").length;
  const approvedHours = rows.filter((item) => item.status === "approved" && item.work_date.startsWith(month)).reduce((sum, item) => sum + Number(item.hours), 0);
  const returned = rows.filter((item) => item.status === "returned").length;

  return (
    <>
      <PageHeader title="Overtime"
        description={isCeo ? "Approve or return overtime. Approved overtime is kept as a record for payroll." : "File overtime for the CEO to approve."}
        actions={canFile ? <Button onClick={() => setEditing("new")}><Plus aria-hidden /> File overtime</Button> : null} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Waiting for CEO" value={waiting} emphasis={isCeo && waiting > 0} hint={isCeo ? "Approve or return below" : "Not decided yet"} />
        <Stat label="Approved this month" value={hoursLabel(approvedHours)} hint={showPerson ? "Everyone's hours" : "Your hours"} />
        <Stat label="Returned" value={returned} hint={returned ? "Fix and resend" : "Nothing returned"} />
      </div>
      {seesAll && canFile ? (
        <div role="group" aria-label="Show" className="flex w-fit gap-1 rounded-lg bg-muted p-1">
          {([["mine", "Mine"], ["everyone", "Everyone"]] as const).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={scope === key} onClick={() => setScope(key)}
              className={cn("flex min-h-9 max-sm:min-h-11 items-center rounded-md px-3 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                scope === key ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}>
              {label}
            </button>
          ))}
        </div>
      ) : null}
      <section aria-label="Overtime requests" className="rounded-xl border bg-card shadow-xs">
        {rows.length === 0 ? (
          <div className="p-4"><EmptyState title="No overtime yet.">{canFile ? "File overtime with the button above." : "Requests show up here when people file them."}</EmptyState></div>
        ) : (
          <>
            <ListToolbar view={view} placeholder="Name, reason, project or #" className="p-3" />
            {view.visible.length === 0 ? <div className="px-4 pb-4"><NoMatches view={view} /></div> : (
              <ul className="divide-y border-t">
                {view.pages.pageItems.map((item) => (
                  <OvertimeRowItem key={item.id} item={item} viewerId={viewerId} isCeo={isCeo} showPerson={showPerson} onEdit={setEditing} />
                ))}
              </ul>
            )}
            <div className="px-3"><ListPagination view={view} label="requests" /></div>
          </>
        )}
      </section>
      {editing ? <OvertimeDialog item={editing === "new" ? undefined : editing} projects={projects} onClose={() => setEditing(null)} /> : null}
    </>
  );
}
