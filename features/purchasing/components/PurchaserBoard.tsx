"use client";

import type { PipelineStat } from "@/features/purchasing/utils/purchaserBoard";
import { SupplierTermsProvider } from "@/features/purchasing/components/SupplierTerms";
import { PipelineCards } from "@/features/purchasing/components/PurchaserSummary";
import { lastTermsBySupplier } from "@/features/purchasing/utils/purchaseStatus";
import { useDeferredValue, useMemo, useState } from "react";
import { useIsWide } from "@/features/purchasing/hooks/useIsWide";
import { Search } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/app/PageHeader";
import { AttentionCount } from "@/components/app/StatusBadge";
import { cn } from "@/lib/utils";
import { STAGE_META, type BoardItem, type BoardTab, matchesStat } from "@/features/purchasing/utils/purchaserBoard";
import type { PurchaseViewer } from "@/features/purchasing/utils/purchaseStatus";
import { PurchaserBoardTable } from "@/features/purchasing/components/PurchaserBoardTable";
import { PurchaserBoardCard } from "@/features/purchasing/components/PurchaserBoardCard";
import { PurchaseRequestDetail } from "@/features/purchasing/components/PurchaseRequestDetail";
import { Pagination, usePagination } from "@/components/app/Pagination";
import { usePhonePageSize } from "@/components/app/useIsPhone";

type Filter = BoardTab | "all";

const TABS: { key: Filter; label: string; short: string }[] = [
  { key: "mine", label: "Your move", short: "Your move" },
  { key: "waiting", label: "Waiting on others", short: "Waiting" },
  { key: "done", label: "Done", short: "Done" },
  { key: "all", label: "All", short: "All" },
];

const EMPTY: Record<Filter, string> = {
  mine: "Nothing is waiting for you.",
  waiting: "Nothing is waiting on the CEO or a delivery.",
  done: "No finished requests yet.",
  all: "Nothing assigned to you yet.",
};

export function PurchaserBoard({ items, stats, userId }: { items: BoardItem[]; stats: PipelineStat[]; userId: string }) {
  // A step box clicked above the list (D-052); null shows the tabs as usual.
  const [stepFilter, setStepFilter] = useState<PipelineStat["key"] | null>(null);
  const [tab, setTab] = useState<Filter>(items.some((item) => STAGE_META[item.stage].tab === "mine") ? "mine" : "all");
  const [query, setQuery] = useState("");
  const [projectName, setProjectName] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheetId, setSheetId] = useState<string | null>(null);

  const supplierTerms = useMemo(() => lastTermsBySupplier(items.map((item) => item.request)), [items]);
  const projects = useMemo(() => [...new Set(items.map((item) => item.projectName))].sort(), [items]);
  const counts = useMemo(() => {
    const result: Record<Filter, number> = { mine: 0, waiting: 0, done: 0, all: items.length };
    for (const item of items) result[STAGE_META[item.stage].tab] += 1;
    return result;
  }, [items]);

  const needle = useDeferredValue(query.trim().toLowerCase());
  const visible = useMemo(() => items.filter(
    (item) =>
      (stepFilter ? matchesStat(item, stepFilter) : tab === "all" || STAGE_META[item.stage].tab === tab) &&
      (!projectName || item.projectName === projectName) &&
      (!needle || item.searchText.includes(needle)),
  ), [items, stepFilter, tab, projectName, needle]);
  // 10 a page; 5 on phones, where each card is taller (D-114).
  const pageSize = usePhonePageSize();
  const pages = usePagination(visible, { pageSize, resetKey: [tab, stepFilter, projectName, needle, pageSize].join("|") });
  // Render only the layout that fits the screen; null (server render) keeps both, hidden by CSS.
  const selected = visible.find((item) => item.request.id === selectedId) ?? visible[0] ?? null;
  const wide = useIsWide();
  const sheetItem = items.find((item) => item.request.id === sheetId) ?? null;
  const viewerFor = (item: BoardItem): PurchaseViewer => ({ role: "purchaser", userId, isSiteEngineer: false, projectStatus: item.projectStatus });
  const canAct = (item: BoardItem) => item.request.purchaser_id === userId && ["active", "on_hold"].includes(item.projectStatus);

  return (
    <SupplierTermsProvider terms={supplierTerms}>
    <PipelineCards stats={stats} selected={stepFilter} onSelect={setStepFilter} />
    {stepFilter ? (
      <p className="hidden items-center gap-2 text-sm md:flex" aria-live="polite">
        Showing <strong>{stats.find((stat) => stat.key === stepFilter)?.label}</strong>
        <button type="button" className="text-primary underline underline-offset-4" onClick={() => setStepFilter(null)}>Show all</button>
      </p>
    ) : null}
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="grid gap-3 xl:rounded-xl xl:border xl:bg-card xl:shadow-xs">
        <div className="grid gap-3 xl:px-4 xl:pt-4">
          <div role="group" aria-label="Show" className="-mx-1 flex gap-1 overflow-x-auto px-1 sm:mx-0 sm:w-fit sm:rounded-lg sm:bg-muted sm:p-1">
            {TABS.map((entry) => {
              const active = entry.key === tab;
              return (
                <button
                  key={entry.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTab(entry.key)}
                  className={cn(
                    "flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium sm:min-h-9 max-sm:min-h-11 sm:rounded-md sm:border-0 sm:px-3",
                    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    active ? "border-primary bg-brand-soft text-primary sm:bg-card sm:text-foreground sm:shadow-xs" : "bg-card text-muted-foreground hover:text-foreground sm:bg-transparent",
                  )}
                >
                  <span className="sm:hidden">{entry.short}</span>
                  <span className="hidden sm:inline">{entry.label}</span>
                  {entry.key === "mine" ? (
                    <AttentionCount count={counts.mine} label={`${counts.mine} waiting for you`} />
                  ) : (
                    <span className={cn("rounded-full px-1.5 text-xs tabular-nums", active ? "bg-white/20 sm:bg-muted" : "bg-muted")}>{counts[entry.key]}</span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative min-w-52 flex-1 sm:max-w-xs">
              <span className="sr-only">Search requests</span>
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Item, #request, supplier" className="h-10 bg-card pl-9" />
            </label>
            {projects.length > 1 ? (
              <label className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground">Project</span>
                <select
                  value={projectName}
                  onChange={(event) => setProjectName(event.target.value)}
                  className="h-10 rounded-lg border border-input bg-card px-3 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <option value="">All projects</option>
                  {projects.map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </label>
            ) : null}
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="xl:px-4 xl:pb-4"><EmptyState title={needle || projectName ? "No requests match." : EMPTY[tab]} /></div>
        ) : (
          <div className="grid gap-3">
            {wide !== false ? (
              <div className="hidden xl:block">
                <PurchaserBoardTable items={pages.pageItems} selectedId={selected?.request.id ?? null} onSelect={setSelectedId} />
              </div>
            ) : null}
            {wide !== true ? (
              <div className="grid gap-3 sm:grid-cols-2 xl:hidden">
                {pages.pageItems.map((item) => (
                  <PurchaserBoardCard key={item.request.id} item={item} canAct={canAct(item)} onOpen={() => setSheetId(item.request.id)} />
                ))}
              </div>
            ) : null}
            <div className="xl:px-3"><Pagination {...pages} label="requests" /></div>
          </div>
        )}
      </div>

      {wide !== false ? (
        // No inner scroll: the panel grows with its content and the page scrolls (D-083).
        <div className="hidden xl:block">
          {selected ? (
            <PurchaseRequestDetail key={selected.request.id} item={selected} viewer={viewerFor(selected)} />
          ) : (
            <div className="rounded-xl border border-dashed bg-card p-6 text-sm text-muted-foreground">Pick a request to see its details.</div>
          )}
        </div>
      ) : null}

      <Dialog open={sheetItem !== null} onOpenChange={(open) => !open && setSheetId(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto p-0 sm:max-w-lg">
          <DialogTitle className="sr-only">Request details</DialogTitle>
          {sheetItem ? <PurchaseRequestDetail item={sheetItem} viewer={viewerFor(sheetItem)} framed={false} /> : null}
        </DialogContent>
      </Dialog>
    </div>
    </SupplierTermsProvider>
  );
}
