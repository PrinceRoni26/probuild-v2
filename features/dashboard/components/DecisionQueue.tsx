"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { formatPeso } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { DecisionItem, DecisionKind } from "@/features/dashboard/utils/decisions";
import { DecisionDetail } from "@/features/dashboard/components/DecisionDetail";
import { DecisionActions } from "@/features/dashboard/components/DecisionActions";

type Filter = DecisionKind | "all";
const TABS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "price", label: "Prices" },
  { key: "request", label: "Requests" },
  { key: "estimate", label: "Estimates" },
  { key: "expense", label: "Expenses" },
];

const KIND_STYLE: Record<DecisionKind, string> = {
  price: "bg-brand-deep text-white",
  request: "bg-brand-soft text-secondary-foreground",
  estimate: "bg-muted text-foreground ring-1 ring-border",
  expense: "bg-secondary text-secondary-foreground ring-1 ring-primary/30",
};
const KIND_SHORT: Record<DecisionKind, string> = { price: "Price", request: "Request", estimate: "Estimate", expense: "Expense" };

const amount = (item: DecisionItem) => (item.amountCents === null ? "—" : `${item.approx ? "≈ " : ""}${formatPeso(item.amountCents)}`);

function KindPill({ item, long = false }: { item: DecisionItem; long?: boolean }) {
  return <span className={cn("rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap", KIND_STYLE[item.kind])}>{long ? item.kindLabel : KIND_SHORT[item.kind]}</span>;
}

function DecisionCard({ item, onDetails }: { item: DecisionItem; onDetails: () => void }) {
  return (
    <article className="grid gap-2 rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <KindPill item={item} long />
        <span className="text-sm text-muted-foreground">{item.ageText}</span>
      </div>
      <div>
        <h3 className="text-lg leading-snug font-semibold">{item.title}</h3>
        <p className="text-sm text-muted-foreground">{item.meta}</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-heading text-xl font-semibold text-brand-deep tabular-nums">{amount(item)}</span>
        <StatusBadge label={item.flag.label} tone={item.flag.tone} />
      </div>
      <p className="text-sm text-muted-foreground">{item.summary}</p>
      <DecisionActions item={item} layout="card" />
      <Button variant="link" className="h-auto justify-self-start px-0" onClick={onDetails}>
        See details<span className="sr-only"> for {item.title}</span>
      </Button>
    </article>
  );
}

/** Everything waiting for the CEO, oldest first. Desktop: list + detail panel. Phone: cards. */
export function DecisionQueue({ items }: { items: DecisionItem[] }) {
  const [tab, setTab] = useState<Filter>("all");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [sheetKey, setSheetKey] = useState<string | null>(null);
  const count = (key: Filter) => (key === "all" ? items.length : items.filter((item) => item.kind === key).length);
  const visible = items.filter((item) => tab === "all" || item.kind === tab);
  const selected = visible.find((item) => item.key === selectedKey) ?? visible[0] ?? null;
  const sheetItem = items.find((item) => item.key === sheetKey) ?? null;

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
      <section className="grid gap-3 xl:rounded-xl xl:border xl:bg-card xl:shadow-xs" aria-labelledby="waiting-heading">
        <div className="grid gap-3 xl:px-4 xl:pt-4">
          <h2 id="waiting-heading" className="text-lg font-semibold text-brand-deep">Waiting for your decision</h2>
          <div role="group" aria-label="Show" className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1">
            {TABS.map((entry) => (
              <button key={entry.key} type="button" aria-pressed={entry.key === tab} onClick={() => setTab(entry.key)}
                className={cn(
                  "flex min-h-9 shrink-0 items-center gap-2 rounded-md px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  entry.key === tab ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                )}>
                {entry.label}
                <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums">{count(entry.key)}</span>
              </button>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="xl:px-4 xl:pb-4"><EmptyState title="Nothing is waiting for you.">New requests, prices and estimates show up here.</EmptyState></div>
        ) : (
          <>
            <ul className="hidden divide-y border-t xl:block">
              {visible.map((item) => {
                const active = item.key === selected?.key;
                return (
                  <li key={item.key} className={cn("relative grid grid-cols-[5.5rem_minmax(0,1fr)_auto_3.5rem] items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40",
                    active && "bg-brand-soft shadow-[inset_3px_0_0_var(--primary)] hover:bg-brand-soft")}>
                    <span><KindPill item={item} /></span>
                    <div className="min-w-0">
                      <button type="button" aria-pressed={active} onClick={() => setSelectedKey(item.key)}
                        className="text-left text-sm font-semibold after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset">
                        {item.title}
                      </button>
                      <p className="truncate text-xs text-muted-foreground">{item.meta}</p>
                    </div>
                    <div className="grid justify-items-end gap-1">
                      <span className="text-sm font-semibold tabular-nums">{amount(item)}</span>
                      <StatusBadge label={item.flag.label} tone={item.flag.tone} />
                    </div>
                    <span className="text-right text-xs text-muted-foreground">{item.ageText}</span>
                  </li>
                );
              })}
            </ul>
            <div className="grid gap-3 sm:grid-cols-2 xl:hidden">
              {visible.map((item) => <DecisionCard key={item.key} item={item} onDetails={() => setSheetKey(item.key)} />)}
            </div>
          </>
        )}
      </section>

      {selected ? (
        <div className="sticky top-6 hidden max-h-[calc(100vh-3rem)] overflow-y-auto rounded-xl xl:block">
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
