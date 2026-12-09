"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Pagination, usePagination } from "@/components/app/Pagination";
import { formatPeso } from "@/lib/money";
import { rowTitle, type UnpaidRow } from "@/features/accounting/utils/unpaid";
import { PaidBar } from "@/features/accounting/components/Bars";
import { useAccountingDialogs } from "@/features/accounting/components/AccountingDialogs";
import type { UnpaidGroup } from "@/features/accounting/components/UnpaidProjectCards";

function paidText(row: UnpaidRow) {
  const paid = `${formatPeso(row.paidCents)} paid`;
  if (row.deliveredCents === 0) return `${paid} · nothing delivered`;
  const all = row.deliveredCents >= row.totalCents;
  if (row.owedForDeliveredCents === 0) return `${paid} · ${all ? "all delivered" : `${formatPeso(row.deliveredCents)} delivered`}`;
  return `${paid} · ${all ? "all delivered" : `${formatPeso(row.deliveredCents)} delivered`}, ${formatPeso(row.owedForDeliveredCents)} owed`;
}

/** One project's unpaid POs, opened from its card (D-098). 10 a page. */
export function UnpaidProjectPos({ group, onBack, resetKey }: { group: UnpaidGroup; onBack: () => void; resetKey: string }) {
  const { openPayment } = useAccountingDialogs();
  const pages = usePagination(group.rows, { pageSize: 10, resetKey });
  const subtotal = group.rows.reduce((sum, row) => sum + row.unpaidCents, 0);
  return (
    <div className="grid gap-3">
      <button type="button" onClick={onBack}
        className="inline-flex w-fit items-center gap-1.5 rounded-sm text-sm text-muted-foreground hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
        <ArrowLeft aria-hidden className="size-4" /> All projects
      </button>
    <section aria-label={group.name} className="rounded-xl border bg-card shadow-xs">
      <div className="flex flex-wrap items-end justify-between gap-2 border-b bg-muted/30 px-4 py-3">
        <div>
          <h2 className="text-lg font-semibold text-brand-deep">{group.name}</h2>
          <p className="text-sm text-muted-foreground">{group.rows.length} unpaid {group.rows.length === 1 ? "PO" : "POs"}</p>
        </div>
        <p className="text-right">
          <span className="block text-xs text-muted-foreground">Unpaid on this project</span>
          <span className="text-lg font-semibold tabular-nums">{formatPeso(subtotal)}</span>
        </p>
      </div>
      <div role="table" aria-label={`Unpaid POs, ${group.name}`} className="divide-y">
        <div role="row" className="hidden px-4 py-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase lg:grid lg:grid-cols-[minmax(0,1.4fr)_7rem_minmax(0,1.3fr)_7rem_11rem_8rem] lg:gap-4">
          <span role="columnheader">PO · Supplier</span><span role="columnheader" className="text-right">PO amount</span>
          <span role="columnheader">Paid</span><span role="columnheader" className="text-right">Balance</span>
          <span role="columnheader">Due</span><span role="columnheader"><span className="sr-only">Action</span></span>
        </div>
        {pages.pageItems.map((row) => (
          <div role="row" key={row.order.id}
            className="grid gap-2 px-4 py-3 lg:grid-cols-[minmax(0,1.4fr)_7rem_minmax(0,1.3fr)_7rem_11rem_8rem] lg:items-center lg:gap-4">
            <div role="cell" className="min-w-0">
              <Link data-row-link href={`/projects/${row.projectId}?tab=purchases`} className="font-medium text-primary underline underline-offset-4">{rowTitle(row)}</Link>
              <p className="text-sm text-muted-foreground">{row.order.supplier_name} · {row.termsText}</p>
            </div>
            <p role="cell" className="tabular-nums lg:text-right"><span className="text-muted-foreground lg:hidden">PO amount </span>{formatPeso(row.totalCents)}</p>
            <div role="cell" className="grid gap-1">
              <PaidBar totalCents={row.totalCents} paidCents={row.paidCents} deliveredCents={row.deliveredCents} />
              <p className="text-xs text-muted-foreground">{paidText(row)}</p>
            </div>
            <p role="cell" className="font-semibold tabular-nums lg:text-right"><span className="font-normal text-muted-foreground lg:hidden">Balance </span>{formatPeso(row.unpaidCents)}</p>
            <div role="cell"><StatusBadge label={row.due.label} tone={row.due.tone} /></div>
            <div role="cell"><Button className="w-full" onClick={() => openPayment(row)}>Record payment</Button></div>
          </div>
        ))}
      </div>
    </section>
      <Pagination {...pages} label="POs" />
    </div>
  );
}
