"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState, Stat } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { formatPeso } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  matchesFilter, rowTitle, UNPAID_FILTERS, unpaidTotals, type UnpaidFilter, type UnpaidRow,
} from "@/features/accounting/utils/unpaid";
import { centsToNumber, downloadExcel } from "@/features/accounting/utils/excelExport";
import { PaidBar } from "@/features/accounting/components/Bars";
import { FilterTabs } from "@/features/accounting/components/FilterTabs";
import { useAccountingDialogs } from "@/features/accounting/components/AccountingDialogs";
import { FilterSelect, SearchField } from "@/components/app/ListControls";
import { Pagination, usePagination } from "@/components/app/Pagination";

function paidText(row: UnpaidRow) {
  const paid = `${formatPeso(row.paidCents)} paid`;
  if (row.deliveredCents === 0) return `${paid} · nothing delivered`;
  const all = row.deliveredCents >= row.totalCents;
  if (row.owedForDeliveredCents === 0) return `${paid} · ${all ? "all delivered" : `${formatPeso(row.deliveredCents)} delivered`}`;
  return `${paid} · ${all ? "all delivered" : `${formatPeso(row.deliveredCents)} delivered`}, ${formatPeso(row.owedForDeliveredCents)} owed`;
}

/** What we still owe suppliers, by project (image 7). Every PO already counts as a project expense. */
export function UnpaidPos({ rows, projectNames, today }: { rows: UnpaidRow[]; projectNames: Record<string, string>; today: string }) {
  const [filter, setFilter] = useState<UnpaidFilter>("all");
  const { openPayment } = useAccountingDialogs();
  const totals = unpaidTotals(rows);
  const [query, setQuery] = useState("");
  const [project, setProject] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = rows.filter((row) => matchesFilter(row, filter) && (!project || row.projectId === project) &&
    (!needle || [row.poNumber, row.order.supplier_name, row.request.item_name, projectNames[row.projectId], `#${row.order.order_no}`].join(" ").toLowerCase().includes(needle)));
  const projectOptions = [...new Set(rows.map((row) => row.projectId))]
    .map((value) => ({ value, label: projectNames[value] ?? "Project" })).sort((a, b) => a.label.localeCompare(b.label));
  const groups = [...new Set(shown.map((row) => row.projectId))]
    .map((projectId) => ({ projectId, name: projectNames[projectId] ?? "Project", rows: shown.filter((row) => row.projectId === projectId) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  // 3 projects per page (D-089).
  const pages = usePagination(groups, { pageSize: 3, resetKey: `${filter}|${project}|${needle}` });

  function exportRows() {
    return downloadExcel(`Unpaid POs ${today}.xlsx`, "Unpaid POs", [
      { header: "Project", width: 24, value: (row: UnpaidRow) => projectNames[row.projectId] ?? "" },
      { header: "PO", width: 16, value: (row) => row.poNumber ?? `Order #${row.order.order_no}` },
      { header: "Item", width: 28, value: (row) => row.request.item_name },
      { header: "Supplier", width: 22, value: (row) => row.order.supplier_name },
      { header: "Terms", width: 24, value: (row) => row.termsText },
      { header: "PO amount", money: true, value: (row) => centsToNumber(row.totalCents) },
      { header: "Paid", money: true, value: (row) => centsToNumber(row.paidCents) },
      { header: "Delivered value", money: true, value: (row) => centsToNumber(row.deliveredCents) },
      { header: "Owed for delivered", money: true, value: (row) => centsToNumber(row.owedForDeliveredCents) },
      { header: "Balance", money: true, value: (row) => centsToNumber(row.unpaidCents) },
      { header: "Due", width: 14, value: (row) => row.due.date ?? row.due.label },
    ], shown);
  }

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total unpaid" value={formatPeso(totals.unpaidCents)}
          hint={`${totals.count} ${totals.count === 1 ? "PO" : "POs"} · ${totals.projects} ${totals.projects === 1 ? "project" : "projects"}`} />
        <Stat label="Overdue" emphasis={totals.overdueCount > 0} hint={`${totals.overdueCount} ${totals.overdueCount === 1 ? "PO" : "POs"}`}
          value={<span className={cn(totals.overdueCents > 0 && "text-danger")}>{formatPeso(totals.overdueCents)}</span>} />
        <Stat label="Due in the next 7 days" emphasis={totals.soonCount > 0} value={formatPeso(totals.soonCents)}
          hint={`${totals.soonCount} ${totals.soonCount === 1 ? "PO" : "POs"}`} />
        <Stat label="Owed for goods already delivered" value={formatPeso(totals.owedForDeliveredCents)} hint="Delivered value minus paid" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <FilterTabs label="Show" options={UNPAID_FILTERS.map((option) => ({ ...option }))} value={filter} onChange={setFilter} />
        <Button variant="outline" onClick={exportRows} disabled={shown.length === 0}>Export to Excel</Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SearchField value={query} onChange={setQuery} placeholder="PO, supplier, item or project" label="Search unpaid POs" />
        {projectOptions.length > 1 ? <FilterSelect label="Project" allLabel="All projects" value={project} onChange={setProject} options={projectOptions} /> : null}
      </div>

      {groups.length === 0 ? (
        <EmptyState title={rows.length === 0 ? "Nothing unpaid." : "No PO matches."}>
          {rows.length === 0 ? "Every uploaded PO is fully paid." : "Change the search or filters above."}
        </EmptyState>
      ) : pages.pageItems.map((group) => {
        const subtotal = group.rows.reduce((sum, row) => sum + row.unpaidCents, 0);
        return (
          <section key={group.projectId} aria-label={group.name} className="rounded-xl border bg-card shadow-xs">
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
              {group.rows.map((row) => (
                <div role="row" key={row.order.id}
                  className="grid gap-2 px-4 py-3 lg:grid-cols-[minmax(0,1.4fr)_7rem_minmax(0,1.3fr)_7rem_11rem_8rem] lg:items-center lg:gap-4">
                  <div role="cell" className="min-w-0">
                    <Link href={`/projects/${row.projectId}?tab=purchases`} className="font-medium text-primary underline underline-offset-4">{rowTitle(row)}</Link>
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
        );
      })}
      <Pagination {...pages} label="projects" />
      <p className="text-sm text-muted-foreground">Projects with nothing unpaid are hidden. The red marker on each bar is the value of what was delivered.</p>
    </div>
  );
}
