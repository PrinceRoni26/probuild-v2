"use client";

import { ChevronRight } from "lucide-react";
import { StatusBadge } from "@/components/app/StatusBadge";
import { formatPeso } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { UnpaidRow } from "@/features/accounting/utils/unpaid";

export type UnpaidGroup = { projectId: string; name: string; rows: UnpaidRow[] };

/** One card per project with something unpaid (D-098). Clicking opens that project's POs. */
export function UnpaidProjectCards({ groups, onOpen }: { groups: UnpaidGroup[]; onOpen: (projectId: string) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {groups.map((group) => {
        const unpaid = group.rows.reduce((sum, row) => sum + row.unpaidCents, 0);
        const overdue = group.rows.filter((row) => row.due.kind === "overdue");
        const soon = group.rows.filter((row) => row.due.kind === "soon");
        const owed = group.rows.reduce((sum, row) => sum + row.owedForDeliveredCents, 0);
        return (
          <button key={group.projectId} type="button" onClick={() => onOpen(group.projectId)}
            className={cn("group grid gap-3 rounded-xl border bg-card p-4 text-left shadow-xs transition-colors hover:border-primary/40 hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              overdue.length > 0 && "border-danger/30")}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-semibold text-brand-deep">{group.name}</h2>
                <p className="text-sm text-muted-foreground">{group.rows.length} unpaid {group.rows.length === 1 ? "PO" : "POs"}</p>
              </div>
              <ChevronRight aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Unpaid</p>
              <p className="text-xl font-semibold tabular-nums">{formatPeso(unpaid)}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {overdue.length ? <StatusBadge label={`${overdue.length} overdue`} tone="danger" /> : null}
              {soon.length ? <StatusBadge label={`${soon.length} due in 7 days`} tone="warning" /> : null}
              {!overdue.length && !soon.length ? <StatusBadge label="Nothing due this week" tone="muted" /> : null}
            </div>
            {owed > 0 ? <p className="text-xs text-muted-foreground">{formatPeso(owed)} owed for goods already delivered</p> : null}
            <span className="mt-auto text-sm font-medium text-primary">View POs</span>
          </button>
        );
      })}
    </div>
  );
}
