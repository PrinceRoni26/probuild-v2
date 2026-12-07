"use client";

import { useState } from "react";
import Link from "next/link";
import { clearRecentDecisionsAction } from "@/actions/dashboard";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useConfirm } from "@/components/app/useConfirm";
import { useRunAction } from "@/components/app/useRunAction";
import { formatDateTime } from "@/lib/dates";
import { formatPeso } from "@/lib/money";
import type { DecidedItem } from "@/features/dashboard/utils/recentDecisions";

const KIND_LABEL: Record<DecidedItem["kind"], string> = { estimate: "Estimate", request: "Request", price: "Price", expense: "Expense" };
const FIRST_SHOWN = 5;

/**
 * What the CEO approved or returned recently, so a decision does not just vanish from the
 * queue (D-053). Newest first; "Clear" hides everything decided so far.
 */
export function RecentDecisions({ items }: { items: DecidedItem[] }) {
  const [showAll, setShowAll] = useState(false);
  const { run, isRunning } = useRunAction();
  const { confirm, confirmDialog } = useConfirm();
  if (items.length === 0) return null;
  const shown = showAll ? items : items.slice(0, FIRST_SHOWN);

  async function clear() {
    const ok = await confirm({
      title: "Clear recently decided?",
      description: "This only tidies your dashboard. The decisions stay in each project's history.",
      confirmLabel: "Clear list",
    });
    if (ok) run(() => clearRecentDecisionsAction(), { success: "Recently decided list cleared.", key: "clear" });
  }

  return (
    <section aria-labelledby="decided-heading" className="grid gap-3 rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="decided-heading" className="text-lg font-semibold text-brand-deep">Recently decided</h2>
          <p className="text-sm text-muted-foreground">What you approved or returned in the last 30 days.</p>
        </div>
        <Button variant="outline" size="sm" onClick={clear} loading={isRunning("clear")}>Clear list</Button>
      </div>
      <ul className="divide-y border-t">
        {shown.map((item) => (
          <li key={item.key} className="grid gap-1 py-3 sm:grid-cols-[5.5rem_minmax(0,1fr)_auto] sm:items-center sm:gap-3">
            <span className="text-xs font-semibold text-muted-foreground uppercase">{KIND_LABEL[item.kind]}</span>
            <div className="min-w-0">
              <Link href={item.href} className="text-sm font-semibold hover:text-primary hover:underline">{item.title}</Link>
              <p className="truncate text-xs text-muted-foreground">{item.project} · {formatDateTime(item.at)}</p>
              {item.decision === "returned" && item.reason ? (
                <p className="text-xs text-muted-foreground">Reason: “{item.reason}”</p>
              ) : null}
            </div>
            <div className="flex items-center gap-2 sm:justify-end">
              {item.amountCents !== null ? <span className="text-sm font-semibold tabular-nums">{formatPeso(item.amountCents)}</span> : null}
              <StatusBadge label={item.decision === "approved" ? "Approved" : "Returned"} tone={item.decision === "approved" ? "success" : "danger"} />
            </div>
          </li>
        ))}
      </ul>
      {items.length > FIRST_SHOWN ? (
        <Button variant="link" className="h-auto justify-self-start px-0" onClick={() => setShowAll(!showAll)}>
          {showAll ? "Show fewer" : `Show all ${items.length}`}
        </Button>
      ) : null}
      {confirmDialog}
    </section>
  );
}
