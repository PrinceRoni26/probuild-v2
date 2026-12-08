"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { StatusBadge } from "@/components/app/StatusBadge";
import { formatPeso } from "@/lib/money";
import { cn } from "@/lib/utils";
import { KindPill } from "@/features/dashboard/components/KindPill";
import type { DecidedItem } from "@/features/dashboard/utils/recentDecisions";

/**
 * Decisions the CEO already made (last 30 days, D-053), shown in the same list and tab as what is
 * waiting, with the same row and card design; only the status says Approved or Returned (D-084).
 */

const badge = (item: DecidedItem) => (
  <StatusBadge label={item.decision === "approved" ? "Approved" : "Returned"} tone={item.decision === "approved" ? "success" : "danger"} />
);
const money = (item: DecidedItem) => (item.amountCents === null ? "" : formatPeso(item.amountCents));
const when = (item: DecidedItem) => `${item.decision === "approved" ? "Approved" : "Returned"} ${item.agoText} ago`;
const reason = (item: DecidedItem) => (item.decision === "returned" && item.reason ? `Reason: “${item.reason}”` : null);

/** Desktop row, same grid as a waiting row. Clicking opens the record. */
export function DecidedRow({ item }: { item: DecidedItem }) {
  const router = useRouter();
  return (
    <li onClick={() => router.push(item.href)}
      className="grid cursor-pointer grid-cols-[5.5rem_minmax(0,1fr)_auto_3.5rem] items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40">
      <span><KindPill kind={item.kind} /></span>
      <div className="min-w-0">
        <Link href={item.href} onClick={(event) => event.stopPropagation()}
          className="rounded-sm text-sm font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          {item.title}
        </Link>
        <p className="truncate text-xs text-muted-foreground">{item.project} · {when(item)}</p>
        {reason(item) ? <p className="truncate text-xs text-muted-foreground">{reason(item)}</p> : null}
      </div>
      <div className="grid justify-items-end gap-1">
        {money(item) ? <span className="text-sm font-semibold tabular-nums">{money(item)}</span> : null}
        {badge(item)}
      </div>
      <span aria-hidden />
    </li>
  );
}

/** Phone/tablet card, same shape as a waiting card. */
export function DecidedCard({ item }: { item: DecidedItem }) {
  return (
    <article className="grid min-w-0 gap-2 rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <KindPill kind={item.kind} />
        <span className="text-sm text-muted-foreground">{when(item)}</span>
      </div>
      <div>
        <h3 className="text-lg leading-snug font-semibold">{item.title}</h3>
        <p className="text-sm text-muted-foreground">{item.project}</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-heading text-xl font-semibold text-brand-deep tabular-nums">{money(item)}</span>
        {badge(item)}
      </div>
      {reason(item) ? <p className="text-sm text-muted-foreground">{reason(item)}</p> : null}
      <Link href={item.href} className={cn("justify-self-start text-sm font-medium text-primary underline-offset-4 hover:underline")}>
        Open<span className="sr-only"> {item.title}</span>
      </Link>
    </article>
  );
}
