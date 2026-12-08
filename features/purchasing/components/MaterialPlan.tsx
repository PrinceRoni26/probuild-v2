"use client";

import { Fragment, useState } from "react";
import { StatusBadge } from "@/components/app/StatusBadge";
import { formatQuantity } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { PlanLine, PlannedLineOption } from "@/features/purchasing/utils/materialPlan";
import { MaterialLineAction } from "@/features/purchasing/components/MaterialLineAction";
import type { PersonOption } from "@/types/app";
import { FilterSelect, SearchField } from "@/components/app/ListControls";
import { Pagination, usePagination } from "@/components/app/Pagination";

type Filter = "all" | "needs" | "left";

function PlanBar({ line }: { line: PlanLine }) {
  const total = Math.max(line.planned ?? 0, line.requested, line.received, 0.01);
  return (
    <div aria-hidden className="flex h-2 overflow-hidden rounded-full bg-border">
      <span className="bg-primary" style={{ width: `${(line.received / total) * 100}%` }} />
      <span className="bg-chart-2" style={{ width: `${(Math.max(0, line.requested - line.received) / total) * 100}%` }} />
    </div>
  );
}

function Quantities({ line }: { line: PlanLine }) {
  return (
    <p className="text-xs text-muted-foreground">
      <strong className="text-foreground tabular-nums">{formatQuantity(line.received)}</strong> · {formatQuantity(line.requested)} ·{" "}
      {line.planned === null ? "—" : formatQuantity(line.planned)} {line.unit}
      {line.planned === null ? " · not on the estimate" : line.aboveBy > 0
        ? <strong className="text-danger"> · {formatQuantity(line.aboveBy)} above plan</strong>
        : line.left && line.left > 0 ? ` · ${formatQuantity(line.left)} left to request` : " · all requested"}
    </p>
  );
}

/** Every material on the approved estimate, how much has arrived, and the one thing to do next. */
export function MaterialPlan({
  lines, projectId, projectName, plannedLines, purchasers, canAct,
}: {
  lines: PlanLine[];
  projectId: string;
  projectName: string;
  plannedLines: PlannedLineOption[];
  purchasers: PersonOption[];
  canAct: boolean;
}) {
  const needs = lines.filter((line) => line.needsYou).length;
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const needle = query.trim().toLowerCase();
  const visible = lines.filter((line) => (filter === "all" || (filter === "needs" ? line.needsYou : (line.left ?? 0) > 0)) &&
    (!groupFilter || line.group === groupFilter) && (!needle || `${line.name} ${line.refs}`.toLowerCase().includes(needle)));
  // 10 lines per page, grouped headings kept on each page (D-089).
  const pages = usePagination(visible, { resetKey: `${filter}|${groupFilter}|${needle}` });
  const groups = [...new Set(pages.pageItems.map((line) => line.group))];
  const groupOptions = [...new Set(lines.map((line) => line.group))].map((value) => ({ value, label: value }));
  const action = (line: PlanLine) => (
    <MaterialLineAction line={line} projectId={projectId} projectName={projectName} plannedLines={plannedLines} purchasers={purchasers} canAct={canAct} />
  );
  const tabs: { key: Filter; label: string }[] = [
    { key: "all", label: "All lines" },
    { key: "needs", label: `Needs you (${needs})` },
    { key: "left", label: "Left to request" },
  ];

  return (
    <section aria-labelledby="plan-heading" className="rounded-xl border bg-card shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
        <div>
          <h2 id="plan-heading" className="text-lg font-semibold text-brand-deep">Material plan</h2>
          <p className="text-sm text-muted-foreground">Every material on the approved estimate, and how much has arrived.</p>
        </div>
        <div role="group" aria-label="Show" className="flex max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1">
          {tabs.map((tab) => (
            <button key={tab.key} type="button" aria-pressed={filter === tab.key} onClick={() => setFilter(tab.key)}
              className={cn("min-h-9 shrink-0 rounded-md px-3 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                filter === tab.key ? "bg-card shadow-xs" : "text-muted-foreground hover:text-foreground")}>
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
        <SearchField value={query} onChange={setQuery} placeholder="Material or reference" label="Search materials" />
        {groupOptions.length > 1 ? <FilterSelect label="Scope" allLabel="All scopes" value={groupFilter} onChange={setGroupFilter} options={groupOptions} /> : null}
      </div>
      {visible.length === 0 ? <p className="border-t px-4 py-8 text-center text-sm text-muted-foreground">Nothing here.</p> : (
        <>
          <table className="hidden w-full text-sm lg:table">
            <thead className="border-y bg-muted/50 text-left text-xs tracking-wide text-muted-foreground uppercase">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-semibold">Material</th>
                <th scope="col" className="w-[32%] px-3 py-2.5 font-semibold">Received · requested · planned</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Where it is</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <Fragment key={group}>
                  <tr className="bg-brand-soft"><th scope="colgroup" colSpan={4} className="px-4 py-2 text-left text-sm font-semibold text-secondary-foreground">{group}</th></tr>
                  {pages.pageItems.filter((line) => line.group === group).map((line) => (
                    <tr key={line.key} className="border-t">
                      <td className="px-4 py-3">
                        <p className="flex flex-wrap items-center gap-2 font-semibold">
                          {line.name}
                          {line.aboveBy > 0 ? <StatusBadge label={`Above estimate +${formatQuantity(line.aboveBy)}`} tone="danger" /> : null}
                          {line.planned === null ? <StatusBadge label="Unplanned" tone="warning" /> : null}
                        </p>
                        <p className="text-xs text-muted-foreground">{line.refs}</p>
                      </td>
                      <td className="px-3 py-3"><div className="grid gap-1.5"><PlanBar line={line} /><Quantities line={line} /></div></td>
                      <td className="px-3 py-3"><StatusBadge {...line.status} /></td>
                      <td className="px-3 py-3">{action(line)}</td>
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>

          <div className="border-t lg:hidden">
            {groups.map((group) => (
              <div key={group}>
                <h3 className="bg-brand-soft px-4 py-2 text-sm font-semibold text-secondary-foreground">{group}</h3>
                <ul className="divide-y">
                  {pages.pageItems.filter((line) => line.group === group).map((line) => (
                    <li key={line.key} className="grid gap-2 px-4 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold">{line.name}</p>
                          <p className="text-xs text-muted-foreground">{line.refs}</p>
                        </div>
                        <StatusBadge {...line.status} />
                      </div>
                      <PlanBar line={line} />
                      <Quantities line={line} />
                      {line.action.kind !== "none" && line.action.kind !== "waiting" && canAct ? <div>{action(line)}</div> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </>
      )}

      <ul className="flex flex-wrap gap-x-4 gap-y-1 border-t px-4 py-3 text-xs text-muted-foreground" aria-label="Bar colors">
        <li className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-sm bg-primary" />Received</li>
        <li className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-sm bg-chart-2" />Requested, not yet received</li>
        <li className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-sm bg-border" />Not requested yet</li>
        <li>Labor and subcontract lines are tracked on Costs, not here.</li>
      </ul>
      <div className="px-3"><Pagination {...pages} label="materials" /></div>
    </section>
  );
}
