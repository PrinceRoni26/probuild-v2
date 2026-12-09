"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import type { PlanLine, PlannedLineOption } from "@/features/purchasing/utils/materialPlan";
import { MaterialLineAction } from "@/features/purchasing/components/MaterialLineAction";
import { MaterialPlanGroup } from "@/features/purchasing/components/MaterialPlanGroup";
import type { PersonOption } from "@/types/app";
import { FilterSelect, SearchField } from "@/components/app/ListControls";
import { Pagination, usePagination } from "@/components/app/Pagination";

type Filter = "all" | "needs" | "left";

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
  // Scopes open and close (D-112): collapsed to begin with, so a phone shows one short list of scopes; a search or
  // filter opens every scope that matches. 10 scopes a page, and 10 materials a page inside an open scope (D-089).
  const narrowed = Boolean(needle) || Boolean(groupFilter) || filter !== "all";
  // What the user opened or closed by hand; a new search or filter starts over.
  const [manual, setManual] = useState<Record<string, boolean>>({});
  const filterKey = `${filter}|${groupFilter}|${needle}`;
  const [lastFilterKey, setLastFilterKey] = useState(filterKey);
  if (lastFilterKey !== filterKey) {
    setLastFilterKey(filterKey);
    setManual({});
  }
  const isOpen = (group: string) => manual[group] ?? narrowed;
  const toggle = (group: string) => setManual((current) => ({ ...current, [group]: !(current[group] ?? narrowed) }));
  const groupList = [...new Set(visible.map((line) => line.group))].map((name) => ({ name, lines: visible.filter((line) => line.group === name) }));
  const pages = usePagination(groupList, { resetKey: `${filter}|${groupFilter}|${needle}` });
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
              className={cn("min-h-9 max-sm:min-h-11 shrink-0 rounded-md px-3 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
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
          <div className="hidden border-y bg-muted/50 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase lg:grid lg:grid-cols-[minmax(0,1fr)_32%_11rem_12rem]">
            <span className="px-4 py-2.5">Material</span>
            <span className="px-3 py-2.5">Received · requested · planned</span>
            <span className="px-3 py-2.5">Where it is</span>
            <span className="px-3 py-2.5">Action</span>
          </div>
          <div className="max-lg:border-t">
            {pages.pageItems.map((group) => (
              <MaterialPlanGroup key={group.name} name={group.name} lines={group.lines} canAct={canAct} action={action}
                open={isOpen(group.name)} onToggle={() => toggle(group.name)} />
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
      <div className="px-3"><Pagination {...pages} label="scopes" /></div>
    </section>
  );
}
