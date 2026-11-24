"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { formatQuantity } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { PublicPlanLine } from "@/features/site-requests/types";

type Filter = "all" | "left" | "moving";

function PlanBar({ line }: { line: PublicPlanLine }) {
  const total = Math.max(line.planned ?? 0, line.requested, line.received, 1);
  return (
    <div aria-hidden className="flex h-2 overflow-hidden rounded-full bg-border">
      <span className="bg-brand-deep" style={{ width: `${(line.received / total) * 100}%` }} />
      <span className="bg-chart-2" style={{ width: `${(Math.max(0, line.requested - line.received) / total) * 100}%` }} />
    </div>
  );
}

/** Quantities only: planned, requested, received, left. No prices (D-035). */
export function PublicPlanList({ lines, onRequest }: { lines: PublicPlanLine[]; onRequest: (line: PublicPlanLine | null) => void }) {
  const [filter, setFilter] = useState<Filter>("all");
  const visible = lines.filter((line) =>
    filter === "left" ? line.left !== null && line.left > 0 : filter === "moving" ? line.open.length > 0 : true);
  const groups = [...new Set(visible.map((line) => line.group))];
  const tabs: { key: Filter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "left", label: "Left to request" },
    { key: "moving", label: "In progress" },
  ];

  return (
    <section aria-labelledby="public-plan-heading" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="public-plan-heading" className="font-heading text-lg font-semibold text-brand-deep">Material plan</h2>
        <div role="group" aria-label="Show" className="flex gap-1 overflow-x-auto rounded-lg bg-muted p-1">
          {tabs.map((tab) => (
            <button key={tab.key} type="button" aria-pressed={filter === tab.key} onClick={() => setFilter(tab.key)}
              className={cn("min-h-9 shrink-0 rounded-md px-3 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                filter === tab.key ? "bg-card text-foreground shadow-xs" : "text-muted-foreground")}>
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <Button variant="outline" className="h-11 border-dashed" onClick={() => onRequest(null)}>
        <Plus aria-hidden /> Something not on the plan
      </Button>

      {lines.length === 0 ? (
        <EmptyState title="No material plan yet.">You can still request items that are not on the plan.</EmptyState>
      ) : visible.length === 0 ? (
        <p className="rounded-xl border bg-card px-4 py-8 text-center text-sm text-muted-foreground">Nothing here.</p>
      ) : (
        groups.map((group) => (
          <div key={group} className="overflow-hidden rounded-xl border bg-card shadow-xs">
            <h3 className="bg-brand-soft px-4 py-2 text-sm font-semibold text-secondary-foreground">{group}</h3>
            <ul className="divide-y">
              {visible.filter((line) => line.group === group).map((line) => (
                <li key={line.key} className="grid gap-2 px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{line.name}</p>
                      <div className="mt-1"><StatusBadge {...line.status} /></div>
                    </div>
                    {line.lineId ? (
                      <Button size="lg" className="h-11 shrink-0" onClick={() => onRequest(line)} aria-label={`Request ${line.name}`}>
                        Request
                      </Button>
                    ) : null}
                  </div>
                  <PlanBar line={line} />
                  <p className="text-sm text-muted-foreground tabular-nums">
                    <strong className="text-foreground">{formatQuantity(line.received)}</strong> received ·{" "}
                    {formatQuantity(line.requested)} requested
                    {line.planned !== null ? <> · of {formatQuantity(line.planned)} {line.unit}</> : <> {line.unit}</>}
                    {line.left !== null ? (
                      line.left >= 0
                        ? <> · <strong className="text-foreground">{formatQuantity(line.left)} left</strong></>
                        : <strong className="text-danger"> · {formatQuantity(-line.left)} above plan</strong>
                    ) : null}
                  </p>
                  {line.open.length ? (
                    <ul className="grid gap-1 text-xs text-muted-foreground">
                      {line.open.slice(0, 3).map((note) => (
                        <li key={note.requestNo}>#{note.requestNo} · {note.by} · {formatQuantity(note.quantity)} {note.unit} · {note.date} · {note.stage}</li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}
