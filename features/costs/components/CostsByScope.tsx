"use client";

import { Fragment, useState } from "react";
import { ChevronRight } from "lucide-react";
import { formatPeso, formatQuantity, type Cents } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { ScopeRow } from "@/features/costs/utils/scopeSummary";
import { Pagination, usePagination } from "@/components/app/Pagination";
import { SearchField } from "@/components/app/ListControls";

const WATCH: Record<ScopeRow["watch"]["tone"], string> = {
  danger: "font-medium text-danger",
  success: "font-medium text-success",
  muted: "text-muted-foreground",
};

function UsedBar({ planned, actual, committed, pending }: { planned: Cents; actual: Cents; committed: Cents; pending: Cents }) {
  const base = Math.max(planned, actual + committed + pending, 1);
  return (
    <div aria-hidden className="flex h-2 overflow-hidden rounded-full bg-border">
      <span className="bg-primary" style={{ width: `${(actual / base) * 100}%` }} />
      <span className="bg-chart-2" style={{ width: `${(committed / base) * 100}%` }} />
      <span className="bg-primary/30" style={{ width: `${(pending / base) * 100}%` }} />
    </div>
  );
}

/** Planned vs used per BOQ scope. A scope opens to show its estimate lines. */
export function CostsByScope({ rows, totals }: { rows: ScopeRow[]; totals: { planned: Cents; used: Cents; left: Cents } }) {
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = rows.filter((row) => !needle || row.label.toLowerCase().includes(needle));
  const pages = usePagination(shown, { resetKey: needle });
  return (
    <section aria-labelledby="scope-heading" className="rounded-xl border bg-card shadow-xs">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
        <h2 id="scope-heading" className="text-lg font-semibold text-brand-deep">By scope (BOQ)</h2>
        <p className="text-sm text-muted-foreground">Select a scope to see its lines</p>
      </div>
      {rows.length > 10 ? <div className="px-4 pb-3"><SearchField value={query} onChange={setQuery} placeholder="Scope" label="Search scopes" /></div> : null}
      {/* contain: inline-size keeps the wide table from stretching the whole tab on phones; it scrolls here instead. */}
      <div className="overflow-x-auto" style={{ contain: "inline-size" }}>
        <table className="w-full min-w-[46rem] text-sm">
          <thead className="border-y bg-muted/50 text-left text-xs tracking-wide text-muted-foreground uppercase">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-semibold">Scope</th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">Planned</th>
              <th scope="col" className="w-[30%] px-3 py-2.5 font-semibold">Used of plan</th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">Left</th>
              <th scope="col" className="px-3 py-2.5 font-semibold">Watch</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {pages.pageItems.map((row) => {
              const expanded = open === row.label;
              return (
                <Fragment key={row.label}>
                  <tr className={cn("hover:bg-muted/40", expanded && "bg-brand-soft/60")}>
                    <th scope="row" className="px-4 py-3 text-left font-semibold">
                      <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : row.label)}
                        className="-mx-1 flex min-h-8 items-center gap-1 rounded-md px-1 text-left transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                        <ChevronRight aria-hidden className={cn("size-4 shrink-0 transition-transform", expanded && "rotate-90")} />
                        {row.label}
                      </button>
                    </th>
                    <td className="px-3 py-3 text-right tabular-nums">{row.plannedCents ? formatPeso(row.plannedCents) : "—"}</td>
                    <td className="px-3 py-3">
                      <div className="grid grid-cols-[minmax(0,1fr)_3rem] items-center gap-3">
                        <UsedBar planned={row.plannedCents} actual={row.actualCents} committed={row.committedCents} pending={row.pendingCents} />
                        <span className="text-right font-medium tabular-nums">{row.usedPct === null ? "—" : `${row.usedPct}%`}</span>
                      </div>
                    </td>
                    <td className={cn("px-3 py-3 text-right tabular-nums", row.leftCents < 0 && "font-semibold text-danger")}>{formatPeso(row.leftCents)}</td>
                    <td className={cn("px-3 py-3", WATCH[row.watch.tone])}>{row.watch.text}</td>
                  </tr>
                  {expanded ? row.lines.map((line) => (
                    <tr key={line.key} className="bg-muted/30 text-xs">
                      <td className="py-2 pr-3 pl-10">
                        {line.label}
                        {line.plannedQuantity !== null ? <span className="text-muted-foreground"> · {formatQuantity(line.receivedQuantity)} of {formatQuantity(line.plannedQuantity)} {line.unit} received</span> : null}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{line.plannedQuantity === null ? "—" : formatPeso(line.plannedCents)}</td>
                      <td className="px-3 py-2"><UsedBar planned={line.plannedCents} actual={line.actualCents} committed={line.committedCents} pending={line.pendingCents} /></td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatPeso(line.plannedCents - line.actualCents - line.committedCents - line.pendingCents)}</td>
                      <td className="px-3 py-2 text-muted-foreground">{line.aboveEstimate ? <span className="text-danger">Above plan</span> : ""}</td>
                    </tr>
                  )) : null}
                </Fragment>
              );
            })}
          </tbody>
          <tfoot className="border-t bg-muted/50 font-semibold">
            <tr>
              <th scope="row" className="px-4 py-3 text-left">Total</th>
              <td className="px-3 py-3 text-right tabular-nums">{formatPeso(totals.planned)}</td>
              <td className="px-3 py-3 font-normal text-muted-foreground">{formatPeso(totals.used)} used incl. pending</td>
              <td className="px-3 py-3 text-right tabular-nums">{formatPeso(totals.left)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="px-3"><Pagination {...pages} label="scopes" /></div>
    </section>
  );
}
