"use client";

import Link from "next/link";
import { useMemo, useState, type PointerEvent, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useListView } from "@/components/app/ListControls";
import { compactPeso } from "@/features/dashboard/utils/compactPeso";
import { cn } from "@/lib/utils";
import { gapOf, needsLook, verdict } from "@/features/dashboard/utils/budgetVsWork";
import type { HealthRow } from "@/features/dashboard/utils/projectHealth";

const DONE = "var(--chart-done, #0b8f85)";
const SPENT = "var(--chart-spent, #c2410c)";
const TICKS = [0, 25, 50, 75, 100];
// 5 roomy rows a page: easy to read and to hover; the weekly chart beside it stretches to match (D-126).
const PAGE_SIZE = 5;
// Row layout ships with the component (not as new Tailwind classes), so a stale dev stylesheet can't drop it.
const CHART_CSS = `
.bvw-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; column-gap: 0.75rem; row-gap: 0.25rem; }
.bvw-row > .bvw-bars { grid-column: 1 / -1; grid-row: 2; }
.bvw-head { display: none; }
@media (min-width: 640px) {
  .bvw-row, .bvw-head { display: grid; grid-template-columns: minmax(7rem, 11rem) minmax(0, 1fr) 6.5rem; align-items: center; column-gap: 0.75rem; }
  .bvw-row > .bvw-bars { grid-column: auto; grid-row: auto; }
}
.bvw-tip { position: absolute; top: 50%; transform: translateY(-50%); }
.bvw-tip-arrow { position: absolute; top: 50%; width: 10px; height: 10px; margin-top: -5px; transform: rotate(45deg); }
.bvw-tip[data-side="right"] .bvw-tip-arrow { left: -6px; }
.bvw-tip[data-side="left"] .bvw-tip-arrow { right: -6px; }
`;

/**
 * Work done vs budget spent for every active project in one grouped bar chart (D-124..D-126):
 * per project a teal "work done" bar and an orange "budget spent" bar on one 0–100% scale.
 * Worst first, 5 a page, one filter; the full searchable list is on Projects → Health.
 */
export function BudgetVsWork({ rows }: { rows: HealthRow[] }) {
  const active = useMemo(() => rows
    .filter((row) => row.status === "active" && row.spentPct !== null)
    .sort((a, b) => gapOf(b) - gapOf(a) || a.name.localeCompare(b.name)), [rows]);
  const view = useListView(active, {
    pageSize: PAGE_SIZE,
    filters: {
      verdict: { label: "Show", allLabel: "All projects", value: (row) => (needsLook(row) ? "look" : verdict(row).key === "track" ? "track" : "other"),
        labels: { look: "Spending ahead", track: "On track", other: "No update / costs missing" }, order: ["look", "track", "other"] },
    },
  });
  const pages = view.pages;

  return (
    <section aria-labelledby="bvw-heading" className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs">
      <style href="bvw-chart" precedence="default">{CHART_CSS}</style>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid gap-1">
          <h2 id="bvw-heading" className="text-base font-semibold text-brand-deep">Work done vs budget spent</h2>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-hidden>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: DONE }} />Work done</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: SPENT }} />Budget spent</span>
          </div>
        </div>
        {active.length > PAGE_SIZE ? (
          <label className="flex items-center gap-2 text-xs">
            <span className="sr-only">Show</span>
            <select value={view.values.verdict ?? ""} onChange={(event) => view.setValue("verdict", event.target.value)}
              className="h-8 rounded-md border border-input bg-card px-2 text-xs hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none max-sm:h-10">
              <option value="">All projects</option>
              {(view.options.verdict ?? []).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
        ) : null}
      </div>

      {active.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No active projects with an approved estimate yet.</p>
      ) : view.visible.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No projects match. <button type="button" className="text-primary underline underline-offset-4" onClick={view.reset}>Show all</button></p>
      ) : (
        <div role="table" aria-label="Work done and budget spent per project" className="-mx-1 grid content-start gap-1">
          <div role="row" className="bvw-head border-b px-3 pb-1 text-xs text-muted-foreground">
            <span role="columnheader">Project</span>
            <span role="columnheader" className="relative mr-10 h-4">
              {TICKS.map((tick) => (
                <span key={tick} className="absolute -translate-x-1/2 tabular-nums" style={{ left: `${tick}%` }}>{tick}%</span>
              ))}
            </span>
            <span role="columnheader" className="text-right">Status</span>
          </div>
          {pages.pageItems.map((row) => <ChartRow key={row.id} row={row} />)}
        </div>
      )}

      {active.length > 0 ? (
        <div className="mt-auto flex items-center justify-between gap-2 border-t pt-2 text-xs text-muted-foreground">
          <span className="tabular-nums">{pages.total ? `${pages.from}–${pages.to} of ${pages.total}` : "0"} projects</span>
          <div className="flex items-center gap-1">
            {pages.pageCount > 1 ? (
              <>
                <PageButton label="Previous page" disabled={pages.page <= 1} onClick={() => pages.setPage(pages.page - 1)}><ChevronLeft className="size-4" aria-hidden /></PageButton>
                <span className="px-1 tabular-nums">{pages.page} / {pages.pageCount}</span>
                <PageButton label="Next page" disabled={pages.page >= pages.pageCount} onClick={() => pages.setPage(pages.page + 1)}><ChevronRight className="size-4" aria-hidden /></PageButton>
              </>
            ) : null}
            <Link href="/projects?tab=health" className="ml-2 font-medium text-primary underline underline-offset-4">All in Health</Link>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function PageButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick}
      className="flex size-8 items-center justify-center rounded-md border hover:bg-muted disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none max-sm:size-10">
      {children}
    </button>
  );
}

function ChartRow({ row }: { row: HealthRow }) {
  const v = verdict(row);
  const spent = row.spentPct ?? 0;
  const done = row.progressPct;
  // Where the pointer is across the row, so the tooltip sits above it and never over the row's text.
  const [tip, setTip] = useState<{ x: number; width: number } | null>(null);
  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    setTip({ x: event.clientX - box.left, width: box.width });
  };
  return (
    <div role="row" onPointerMove={onMove} onPointerLeave={() => setTip(null)}
      className="bvw-row relative rounded-lg px-3 py-3 transition-colors">
      <div role="cell" className="min-w-0">
        <Link data-row-link href={`/projects/${row.id}?tab=progress`} className="block truncate text-sm font-medium text-foreground">{row.name}</Link>
      </div>
      <div role="cell" className="bvw-bars"
        aria-label={`${done === null ? "No progress posted" : `${done}% of the work done`}, ${spent}% of the cost budget spent`}>
        <div className="relative mr-10 grid gap-1 py-0.5">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            {TICKS.slice(1).map((tick) => (
              <span key={tick} className={cn("absolute inset-y-0 w-px", tick === 100 ? "bg-border" : "bg-border/60")} style={{ left: `${tick}%` }} />
            ))}
          </div>
          <Bar value={done} color={DONE} label="done" />
          <Bar value={spent} color={SPENT} label="spent" />
        </div>
      </div>
      <div role="cell" className="justify-self-end">
        <StatusBadge label={v.short} tone={v.tone} />
      </div>
      {tip ? <Tooltip row={row} x={tip.x} rowWidth={tip.width} /> : null}
    </div>
  );
}

const TIP_WIDTH = 200;

/** Compact hover card beside the pointer, inside the hovered row, so the rows around it stay readable. */
function Tooltip({ row, x, rowWidth }: { row: HealthRow; x: number; rowWidth: number }) {
  // Right of the pointer; flips to the left when there is no room.
  const side = x + 16 + TIP_WIDTH > rowWidth ? "left" : "right";
  const left = side === "right" ? x + 16 : x - 16 - TIP_WIDTH;
  return (
    <div aria-hidden data-side={side} className="bvw-tip pointer-events-none z-30 rounded-lg border bg-card px-3 py-1.5 text-xs shadow-lg"
      style={{ left, width: TIP_WIDTH }}>
      <p className="flex items-center gap-3 tabular-nums">
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: DONE }} />
          <span className="font-semibold text-foreground">{row.progressPct === null ? "No update" : `${row.progressPct}% done`}</span></span>
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: SPENT }} />
          <span className="font-semibold text-foreground">{row.spentPct ?? 0}% spent</span></span>
      </p>
      <p className="mt-0.5 truncate text-muted-foreground tabular-nums">
        {compactPeso(row.spentCents)} of {row.baselineCents ? compactPeso(row.baselineCents) : "—"}
      </p>
      <span className={cn("bvw-tip-arrow bg-card", side === "right" ? "border-b border-l" : "border-t border-r")} />
    </div>
  );
}

function Bar({ value, color, label }: { value: number | null; color: string; label: string }) {
  const width = value === null ? 0 : Math.min(value, 100);
  return (
    <div className="relative h-2.5">
      <div className="absolute inset-y-0 left-0 rounded-r-sm" style={{ width: `${width}%`, background: color }} />
      <span className="absolute top-1/2 -translate-y-1/2 pl-1.5 text-xs leading-none font-semibold whitespace-nowrap text-foreground tabular-nums"
        style={{ left: `${width}%` }}>
        {value === null ? <span className="font-normal text-muted-foreground">no update</span> : `${value}%`}
        <span className="sr-only"> {label}</span>
      </span>
    </div>
  );
}
