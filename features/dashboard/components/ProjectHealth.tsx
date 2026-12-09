"use client";

import Link from "next/link";
import { StatusBadge } from "@/components/app/StatusBadge";
import { cn } from "@/lib/utils";
import { PROJECT_STATUS } from "@/features/projects/utils/projectStatus";
import type { HealthRow } from "@/features/dashboard/utils/projectHealth";
import { ListPagination, ListToolbar, NoMatches, useListView } from "@/components/app/ListControls";

const WATCH_CLASS: Record<HealthRow["watch"]["tone"], string> = {
  danger: "font-semibold text-danger",
  success: "font-medium text-success",
  muted: "font-medium text-muted-foreground",
};

function MiniBar({ label, value, className }: { label: string; value: number | null; className: string }) {
  return (
    <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_2.5rem] items-center gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-border">
        {value !== null ? <span className={cn("block h-full rounded-full", className)} style={{ width: `${Math.min(100, value)}%` }} /> : null}
      </span>
      <span className="text-right font-medium tabular-nums">{value === null ? "—" : `${value}%`}</span>
    </div>
  );
}

function SpentVsProgress({ row }: { row: HealthRow }) {
  return (
    <div className="grid gap-1">
      <MiniBar label="Spent" value={row.spentPct} className={row.spendingAhead ? "bg-danger" : "bg-primary"} />
      <MiniBar label="Progress" value={row.progressPct} className="bg-chart-2" />
    </div>
  );
}

/** Spending compared with work done, one row per running project. */
export function ProjectHealth({ rows }: { rows: HealthRow[] }) {
  const view = useListView(rows, {
    search: (row) => row.name,
    filters: {
      status: { label: "Status", allLabel: "All statuses", value: (row) => row.status,
        labels: Object.fromEntries(Object.entries(PROJECT_STATUS).map(([key, meta]) => [key, meta.label])), order: Object.keys(PROJECT_STATUS) },
      watch: { label: "Show", allLabel: "All projects", value: (row) => (row.watch.tone === "danger" ? "attention" : row.late ? "late" : "ok"),
        labels: { attention: "Needs attention", late: "Late deliveries", ok: "On track" }, order: ["attention", "late", "ok"] },
    },
  });
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="health-heading" className="rounded-xl border bg-card shadow-xs">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
        <h2 id="health-heading" className="text-lg font-semibold text-brand-deep">Project health</h2>
        <p className="text-sm text-muted-foreground">Spent = orders and approved expenses as a share of the cost budget</p>
      </div>
      <ListToolbar view={view} placeholder="Project name" className="px-4 pb-3" />
      {view.visible.length === 0 ? <div className="px-4 pb-4"><NoMatches view={view} /></div> : null}

      <table className="hidden w-full text-sm lg:table">
        <thead className="border-y bg-muted/50 text-left text-xs tracking-wide text-muted-foreground uppercase">
          <tr>
            <th scope="col" className="px-4 py-2.5 font-semibold">Project</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">Status</th>
            <th scope="col" className="w-[28%] px-3 py-2.5 font-semibold">Spent vs progress</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">Open purchases</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">Late</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">Watch</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {view.pages.pageItems.map((row) => (
            <tr key={row.id} className="transition-colors hover:bg-muted/40">
              <td className="px-4 py-3">
                <Link data-row-link href={`/projects/${row.id}`} className="font-semibold text-primary underline underline-offset-4">{row.name}</Link>
                <p className="text-xs text-muted-foreground">{row.estimateText}</p>
              </td>
              <td className="px-3 py-3"><StatusBadge {...PROJECT_STATUS[row.status]} /></td>
              <td className="px-3 py-3"><SpentVsProgress row={row} /></td>
              <td className="px-3 py-3 tabular-nums">{row.openPurchases ? `${row.openPurchases} open` : "None"}</td>
              <td className={cn("px-3 py-3 tabular-nums", row.late ? "font-semibold text-danger" : "text-muted-foreground")}>{row.late ? `${row.late} late` : "—"}</td>
              <td className={cn("px-3 py-3", WATCH_CLASS[row.watch.tone])}>{row.watch.text}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <ul className="divide-y border-t lg:hidden">
        {view.pages.pageItems.map((row) => (
          <li key={row.id} data-row-card className="grid gap-2 px-4 py-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <Link data-row-link href={`/projects/${row.id}`} className="font-semibold text-primary underline underline-offset-4">{row.name}</Link>
                <p className="text-xs text-muted-foreground">{row.estimateText}</p>
              </div>
              <StatusBadge {...PROJECT_STATUS[row.status]} />
            </div>
            <SpentVsProgress row={row} />
            <p className="flex flex-wrap gap-x-3 text-sm">
              <span className={WATCH_CLASS[row.watch.tone]}>{row.watch.text}</span>
              <span className="text-muted-foreground">{row.openPurchases} open{row.late ? ` · ${row.late} late` : ""}</span>
            </p>
          </li>
        ))}
      </ul>
      <div className="px-3"><ListPagination view={view} label="projects" /></div>
    </section>
  );
}
