"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/app/PageHeader";
import { Pagination, usePagination } from "@/components/app/Pagination";
import { SearchField } from "@/components/app/ListControls";
import { usePhonePageSize } from "@/components/app/useIsPhone";
import { StatusBadge } from "@/components/app/StatusBadge";
import { formatPeso } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { DecisionItem, DecisionKind } from "@/features/dashboard/utils/decisions";
import { DecisionDetail } from "@/features/dashboard/components/DecisionDetail";
import { DecisionActions } from "@/features/dashboard/components/DecisionActions";
import { DecidedCard, DecidedRow } from "@/features/dashboard/components/DecidedItems";
import { KindPill } from "@/features/dashboard/components/KindPill";
import type { DecidedItem } from "@/features/dashboard/utils/recentDecisions";

type Filter = DecisionKind | "all";
const TABS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "price", label: "Prices" },
  { key: "request", label: "Requests" },
  { key: "estimate", label: "Estimates" },
  { key: "expense", label: "Expenses" },
];

const amount = (item: DecisionItem) => (item.amountCents === null ? "—" : `${item.approx ? "≈ " : ""}${formatPeso(item.amountCents)}`);

function DecisionCard({ item, onDetails }: { item: DecisionItem; onDetails: () => void }) {
  return (
    <article className="grid min-w-0 gap-2 rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <KindPill kind={item.kind} label={item.kindLabel} />
        <span className="text-sm text-muted-foreground">{item.ageText}</span>
      </div>
      <div>
        <h3 className="text-lg leading-snug font-semibold break-words">{item.title}</h3>
        {/* Phones show a compact card (D-114): title, amount, one button; the rest is under "See details". */}
        <p className="text-sm break-words text-muted-foreground max-sm:hidden">{item.meta}</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-heading text-xl font-semibold text-brand-deep tabular-nums">{amount(item)}</span>
        <div className="flex flex-wrap gap-1.5">
          {item.priority ? <StatusBadge label={item.priority.label} tone={item.priority.tone} /> : null}
          <span className="max-sm:hidden"><StatusBadge label={item.flag.label} tone={item.flag.tone} /></span>
        </div>
      </div>
      <p className="text-sm text-muted-foreground max-sm:hidden">{item.summary}</p>
      <DecisionActions item={item} layout="card" />
      <Button variant="link" className="h-auto justify-self-start px-0" onClick={onDetails}>
        See details<span className="sr-only"> for {item.title}</span>
      </Button>
    </article>
  );
}

/**
 * The CEO's decisions in one place: what is waiting (list + detail panel on desktop, cards on
 * phone), followed in the same list and tab by what was approved or returned (D-084).
 */
export function DecisionQueue({ items, decided }: { items: DecisionItem[]; decided: DecidedItem[] }) {
  const [tab, setTab] = useState<Filter>("all");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [sheetKey, setSheetKey] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const found = (text: string) => !needle || text.toLowerCase().includes(needle);
  // Counts everything listed under the tab: waiting plus approved or returned (D-084).
  const count = (key: Filter) =>
    key === "all" ? items.length + decided.length : items.filter((item) => item.kind === key).length + decided.filter((item) => item.kind === key).length;
  const visible = items.filter((item) => (tab === "all" || item.kind === tab) && found(`${item.title} ${item.meta}`));
  const decidedVisible = decided.filter((item) => (tab === "all" || item.kind === tab) && found(`${item.title} ${item.project}`));
  // One list, 10 per page: waiting first (urgent, then newest), then approved or returned (D-088).
  type Row = { type: "waiting"; item: DecisionItem } | { type: "decided"; item: DecidedItem };
  const rows: Row[] = [
    ...visible.map((item): Row => ({ type: "waiting", item })),
    ...decidedVisible.map((item): Row => ({ type: "decided", item })),
  ];
  // 10 a page; 5 on phones, where each card is taller (D-114).
  const pageSize = usePhonePageSize();
  const pages = usePagination(rows, { pageSize, resetKey: `${tab}|${needle}|${pageSize}` });
  const pageWaiting = pages.pageItems.flatMap((row) => (row.type === "waiting" ? [row.item] : []));
  const selected = visible.find((item) => item.key === selectedKey) ?? pageWaiting[0] ?? null;
  const sheetItem = items.find((item) => item.key === sheetKey) ?? null;

  return (
    // No inner scrollbars (D-107): the list (paged) and the detail panel grow with their content and the
    // page scrolls. The detail panel stays in view while the page scrolls (sticky).
    <div className={cn("grid items-start gap-4", selected && "xl:grid-cols-[minmax(0,1fr)_400px]")}>
      <section className="flex min-w-0 flex-col gap-3 xl:overflow-hidden xl:rounded-xl xl:border xl:bg-card xl:shadow-xs" aria-labelledby="waiting-heading">
        <div className="grid gap-3 xl:px-4 xl:pt-4">
          <h2 id="waiting-heading" className="text-lg font-semibold text-brand-deep">Waiting for your decision</h2>
          <div role="group" aria-label="Show" className="flex w-fit max-w-full flex-wrap gap-1 rounded-lg bg-muted p-1 sm:flex-nowrap sm:overflow-x-auto">
            {TABS.map((entry) => (
              <button key={entry.key} type="button" aria-pressed={entry.key === tab} onClick={() => setTab(entry.key)}
                className={cn(
                  "flex min-h-9 max-sm:min-h-11 shrink-0 items-center gap-2 rounded-md px-3 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  entry.key === tab ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                )}>
                {entry.label}
                <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums">{count(entry.key)}</span>
              </button>
            ))}
          </div>
          <SearchField value={query} onChange={setQuery} placeholder="Item, project or person" label="Search decisions" />
        </div>

        {visible.length === 0 && decidedVisible.length === 0 ? (
          <div className="xl:px-4 xl:pb-4">{needle ? <EmptyState title="Nothing matches your search." /> : <EmptyState title="Nothing is waiting for you.">New requests, prices and estimates show up here.</EmptyState>}</div>
        ) : (
          <>
            <ul className="hidden divide-y border-y xl:block">
              {pages.pageItems.map((row) => {
                if (row.type === "decided") return <DecidedRow key={row.item.key} item={row.item} />;
                const item = row.item;
                const active = item.key === selected?.key;
                return (
                  <li key={item.key} onClick={() => setSelectedKey(item.key)} className={cn("grid cursor-pointer grid-cols-[5.5rem_minmax(0,1fr)_auto_3.5rem] items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40",
                    active && "bg-brand-soft shadow-[inset_3px_0_0_var(--primary)] hover:bg-brand-soft")}>
                    <span><KindPill kind={item.kind} /></span>
                    <div className="min-w-0">
                      <button type="button" aria-pressed={active} onClick={() => setSelectedKey(item.key)}
                        className="rounded-sm text-left text-sm font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                        {item.title}
                      </button>
                      <p className="truncate text-xs text-muted-foreground">{item.meta}</p>
                    </div>
                    <div className="grid justify-items-end gap-1">
                      <span className="text-sm font-semibold tabular-nums">{amount(item)}</span>
                      <div className="flex flex-wrap justify-end gap-1">
                        {item.priority ? <StatusBadge label={item.priority.label} tone={item.priority.tone} /> : null}
                        <StatusBadge label={item.flag.label} tone={item.flag.tone} />
                      </div>
                    </div>
                    <span className="text-right text-xs text-muted-foreground">{item.ageText}</span>
                  </li>
                );
              })}
            </ul>
            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2 xl:hidden">
              {pages.pageItems.map((row) => row.type === "waiting"
                ? <DecisionCard key={row.item.key} item={row.item} onDetails={() => setSheetKey(row.item.key)} />
                : <DecidedCard key={row.item.key} item={row.item} />)}
            </div>
            {pages.pageCount > 1 ? <div className="shrink-0 xl:px-3 xl:pb-3"><Pagination {...pages} label="items" /></div> : null}
          </>
        )}
      </section>

      {selected ? (
        <div className="hidden min-w-0 rounded-xl xl:sticky xl:top-6 xl:block">
          <DecisionDetail key={selected.key} item={selected} />
        </div>
      ) : null}

      <Dialog open={sheetItem !== null} onOpenChange={(open) => !open && setSheetKey(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto p-0 sm:max-w-lg">
          <DialogTitle className="sr-only">Details</DialogTitle>
          {sheetItem ? <DecisionDetail item={sheetItem} framed={false} /> : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
