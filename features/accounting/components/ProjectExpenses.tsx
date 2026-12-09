"use client";

import { usePendingNavigate } from "@/components/app/PendingTabs";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState, Notice } from "@/components/app/PageHeader";
import { NativeSelect } from "@/components/app/FormField";
import { formatPeso, toCents } from "@/lib/money";
import type { ExpenseStatus, ExpenseWithAllocations } from "@/types/app";
import type { ExpenseProject } from "@/features/accounting/server/getAccounting";
import { allocationText, CATEGORY_LABELS, lineLookup, sortExpenses } from "@/features/accounting/utils/expenses";
import { kindPlans } from "@/features/accounting/utils/plan";
import { expenseWhat, expenseWhen } from "@/features/accounting/utils/display";
import { centsToNumber, downloadExcel } from "@/features/accounting/utils/excelExport";
import { KindBar } from "@/features/accounting/components/Bars";
import { FilterTabs } from "@/features/accounting/components/FilterTabs";
import { ExpenseTable, TABLE_STATUS } from "@/features/accounting/components/ExpenseTable";
import { FilterSelect, SearchField } from "@/components/app/ListControls";

const CARD_TITLE: Record<string, string> = {
  labor: "Labor", subcontractor: "Subcontractors", equipment: "Equipment, fuel, hauling", permits_misc: "Permits, fees, misc.",
};

type Filter = "all" | ExpenseStatus;

/** Project picker: changes ?project= so the page reloads that project's expenses. */
export function ProjectPicker({ projects, value }: { projects: ExpenseProject[]; value: string }) {
  const navigate = usePendingNavigate();
  const [selected, setSelected] = useState(value); // shows the pick at once while it loads
  return (
    <label className="flex items-center gap-2 text-sm text-muted-foreground">
      Project
      <NativeSelect value={selected} className="h-10 w-auto min-w-56 font-semibold text-foreground"
        onChange={(event) => {
          setSelected(event.target.value);
          navigate(`/accounting/expenses?project=${event.target.value}`);
        }}>
        {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
      </NativeSelect>
    </label>
  );
}

/** One project's expenses (image 8): approved vs planned per kind, and the list by status. */
export function ProjectExpenses({ project, expenses, today }: { project: ExpenseProject; expenses: ExpenseWithAllocations[]; today: string }) {
  const [filter, setFilter] = useState<Filter>("all");
  const lookup = lineLookup(project.boq);
  const cards = kindPlans(project.boq, expenses);
  const count = (status: ExpenseStatus) => expenses.filter((expense) => expense.status === status).length;
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = expenses.filter((expense) => (filter === "all" || expense.status === filter) && (!kind || expense.category === kind) &&
    (!needle || [expenseWhat(expense), expense.payee, expense.reference_no, expense.description, String(expense.expense_no)].join(" ").toLowerCase().includes(needle)));
  const kinds = [...new Set(expenses.map((expense) => expense.category))].map((value) => ({ value, label: CATEGORY_LABELS[value] }));
  const approvedCents = expenses.filter((e) => e.status === "approved").reduce((sum, e) => sum + toCents(e.amount), 0);

  const exportRows = () => downloadExcel(`Expenses ${project.name} ${today}.xlsx`, "Expenses", [
    { header: "No.", width: 8, value: (e: ExpenseWithAllocations) => e.expense_no },
    { header: "Kind", width: 26, value: (e) => CATEGORY_LABELS[e.category] },
    { header: "What", width: 30, value: (e) => expenseWhat(e) },
    { header: "Detail", width: 30, value: (e) => expenseWhen(e) },
    { header: "Estimate line", width: 30, value: (e) => allocationText(e, lookup) },
    { header: "Date", width: 12, value: (e) => e.expense_date },
    { header: "Amount", money: true, value: (e) => centsToNumber(toCents(e.amount)) },
    { header: "Status", width: 12, value: (e) => TABLE_STATUS[e.status].label },
    { header: "CEO note / void reason", width: 30, value: (e) => e.return_reason ?? e.void_reason ?? "" },
  ], sortExpenses(shown));

  return (
    <div className="grid gap-4" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
      {!project.hasEstimate ? <Notice tone="warning">Expenses are tied to the approved estimate. This project has none yet.</Notice> : null}
      {/* Two per row on phones too (D-114). */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map((card) => (
          <div key={card.kind} className="grid min-w-0 gap-2 rounded-xl border bg-card p-3 shadow-xs sm:p-4">
            <p className="text-xs font-medium tracking-wide break-words text-muted-foreground uppercase">{CARD_TITLE[card.kind]}</p>
            <p className="text-base font-semibold break-words tabular-nums sm:text-xl">{formatPeso(card.approvedCents)}</p>
            <KindBar plannedCents={card.plannedCents} approvedCents={card.approvedCents} waitingCents={card.waitingCents} />
            <p className="text-xs text-muted-foreground">
              {card.plannedCents > 0 ? `of ${formatPeso(card.plannedCents)} planned` : "No planned lines in the estimate"}
              {card.waitingCents > 0 ? ` · ${formatPeso(card.waitingCents)} with CEO` : ""}
            </p>
          </div>
        ))}
      </div>

      <section aria-label="Expenses" className="rounded-xl border bg-card shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
          <FilterTabs label="Status" value={filter} onChange={setFilter} options={[
            { key: "all", label: "All", count: expenses.length },
            { key: "submitted", label: "With CEO", count: count("submitted") },
            { key: "returned", label: "Returned", count: count("returned") },
            { key: "approved", label: "Approved", count: count("approved") },
            { key: "voided", label: "Voided", count: count("voided") },
          ]} />
          <Button variant="outline" onClick={exportRows} disabled={shown.length === 0}>Export to Excel</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <SearchField value={query} onChange={setQuery} placeholder="What, paid to, reference or #" label="Search expenses" />
          {kinds.length > 1 ? <FilterSelect label="Kind" allLabel="All kinds" value={kind} onChange={setKind} options={kinds} /> : null}
        </div>
        {shown.length === 0 ? (
          <div className="p-4"><EmptyState title={expenses.length ? "No expense matches." : "No expenses on this project yet."} /></div>
        ) : <ExpenseTable expenses={shown} variant="project" lookup={lookup} />}
        <div className="flex flex-wrap justify-between gap-2 border-t px-4 py-3 text-sm text-muted-foreground">
          <span>Only approved expenses count in project costs. Voided ones stay here, crossed out.</span>
          <span>Approved total <strong className="text-foreground tabular-nums">{formatPeso(approvedCents)}</strong></span>
        </div>
      </section>
    </div>
  );
}
