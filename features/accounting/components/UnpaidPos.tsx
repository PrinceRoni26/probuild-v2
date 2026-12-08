"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { EmptyState, Stat } from "@/components/app/PageHeader";
import { formatPeso } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  matchesFilter, UNPAID_FILTERS, unpaidTotals, type UnpaidFilter, type UnpaidRow,
} from "@/features/accounting/utils/unpaid";
import { centsToNumber, downloadExcel } from "@/features/accounting/utils/excelExport";
import { UnpaidProjectCards } from "@/features/accounting/components/UnpaidProjectCards";
import { UnpaidProjectPos } from "@/features/accounting/components/UnpaidProjectPos";
import { FilterTabs } from "@/features/accounting/components/FilterTabs";
import { FilterSelect, SearchField } from "@/components/app/ListControls";
import { Pagination, usePagination } from "@/components/app/Pagination";

/** What we still owe suppliers, by project (image 7). Every PO already counts as a project expense. */
export function UnpaidPos({ rows, projectNames, today }: { rows: UnpaidRow[]; projectNames: Record<string, string>; today: string }) {
  const [filter, setFilter] = useState<UnpaidFilter>("all");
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
  // Card grid: 6 a page (D-089).
  const pages = usePagination(groups, { pageSize: 6, resetKey: `${filter}|${project}|${needle}` });
  // `?project=…` opens one project's POs; browser Back returns to the cards (D-098).
  const params = useSearchParams();
  const openId = params.get("project");
  const selected = openId ? groups.find((group) => group.projectId === openId)
    ?? { projectId: openId, name: projectNames[openId] ?? "Project", rows: [] } : null;
  function openProject(projectId: string | null) {
    const url = new URL(window.location.href);
    if (projectId) url.searchParams.set("project", projectId); else url.searchParams.delete("project");
    window.history.pushState(null, "", url);
    window.scrollTo({ top: 0 });
  }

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
        {projectOptions.length > 1 && !selected ? <FilterSelect label="Project" allLabel="All projects" value={project} onChange={setProject} options={projectOptions} /> : null}
      </div>

      {selected ? <UnpaidProjectPos group={selected} onBack={() => openProject(null)} resetKey={`${filter}|${needle}`} /> : groups.length === 0 ? (
        <EmptyState title={rows.length === 0 ? "Nothing unpaid." : "No PO matches."}>
          {rows.length === 0 ? "Every uploaded PO is fully paid." : "Change the search or filters above."}
        </EmptyState>
      ) : (
        <>
          <UnpaidProjectCards groups={pages.pageItems} onOpen={openProject} />
          <Pagination {...pages} label="projects" />
        </>
      )}
      <p className="text-sm text-muted-foreground">Projects with nothing unpaid are hidden. The red marker on each bar is the value of what was delivered.</p>
    </div>
  );
}
