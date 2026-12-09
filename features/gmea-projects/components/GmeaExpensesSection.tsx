"use client";
import { PhoneCards } from "@/components/app/PhoneCards";
import { useState } from "react";
import { Eye, Pencil, Plus, Trash2 } from "lucide-react-gmea";
import { useSWRConfig } from "swr";
import type { Expense, GmeaExpenseOptions, GmeaProject } from "@/features/gmea-projects/types";
import {
  buttonClass,
  inputClass,
  EXPENSE_CATEGORIES,
} from "@/features/gmea-projects/utils/gmeaConstants";
import { expenseBreakdown, formatMoney, sumMoney } from "@/features/gmea-projects/utils/gmeaCalculations";
import GmeaWorkbookBalanceDetails from "@/features/gmea-projects/components/GmeaWorkbookBalanceDetails";
import { parseExpenseDescriptions } from "@/features/gmea-projects/utils/expenseDescriptions";
import { useGmeaMutation } from "@/features/gmea-projects/hooks/useGmeaMutation";
import GmeaExpenseForm from "@/features/gmea-projects/components/GmeaExpenseForm";
import GmeaConfirmButton from "@/features/gmea-projects/components/GmeaConfirmButton";
import { markGmeaExpenseViewedAction } from "@/actions/gmeaProjects";
import { Pagination, usePagination } from "@/components/app/Pagination";
import { SearchField } from "@/components/app/ListControls";
export default function GmeaExpensesSection({
  project,
  expenseOptions,
  canEdit,
}: {
  project: GmeaProject;
  expenseOptions: GmeaExpenseOptions;
  canEdit: boolean;
}) {
  const [editor, setEditor] = useState<{ expense?: Expense } | null>(null),
    [category, setCategory] = useState("");
  const save = useGmeaMutation(project);
  const { mutate } = useSWRConfig();
  function openExpense(expense: Expense) {
    setEditor({ expense });
    if (!canEdit && expense.is_new) {
      void markGmeaExpenseViewedAction(project.id, expense.id)
        .then(async () => {
          await mutate(["gmea-project", project.id]);
          await mutate("gmea-projects:list");
          window.dispatchEvent(new Event("gmea:expense-viewed"));
        })
        .catch(() => undefined);
    }
  }
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const visible = project.expenses.filter(
    (e) => !(e.workbook_balance && e.amount === 0) && (!category || e.category === category) &&
      (!needle || `${e.description} ${e.supplier}`.toLowerCase().includes(needle)),
  );
  const pages = usePagination(visible, { resetKey: `${category}|${needle}` });
  const amounts = visible.map(expenseBreakdown);
  const expenseStats = [
    { label: "Total expenses", value: sumMoney(amounts.map((amount) => amount.gross)) },
    { label: "Input VAT", value: sumMoney(amounts.map((amount) => amount.vat)) },
    { label: "Refunded Sir Edward", value: sumMoney(visible.map((expense) => expense.refunded_amount ?? 0)) },
  ];
  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-950">Expenses</h2>
          <p className="mt-1 text-sm text-slate-500">Project spending and payment records.</p>
        </div>
        <SearchField value={query} onChange={setQuery} placeholder="Description or supplier" label="Search expenses" />
        {canEdit && (
          <button className={buttonClass} onClick={() => setEditor({})}>
            <Plus size={16} aria-hidden="true" /> New expense
          </button>
        )}
      </header>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <select
          aria-label="Filter expense category"
          className={inputClass + " sm:max-w-64"}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">All categories</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <div className="grid w-full gap-2 sm:grid-cols-3 lg:w-auto">
          {expenseStats.map((stat) => (
            <div key={stat.label} className="min-w-48 rounded-xl border border-slate-200/70 bg-slate-50 px-4 py-3 tabular-nums">
              <p className="text-xs font-medium text-slate-500">{stat.label}</p>
              <p className="mt-1 text-base font-semibold text-slate-950">{formatMoney(stat.value)}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200" style={{ contain: "inline-size" }}>
        <PhoneCards><table data-row-hover="none" className="w-full min-w-[1120px] text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold text-slate-600 [&_th]:py-4">
            <tr>
              {[
                "Date",
                "Description / category",
                "Supplier / invoice",
                "Payment method",
                "Base",
                "Input VAT",
                "Total",
                "Refunded Sir Edward",
                "Actions",
              ].map((h) => (
                <th className="p-3" key={h}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 tabular-nums">
            {pages.pageItems.map((e) => {
              const a = expenseBreakdown(e);
              const editable = canEdit && !e.workbook_balance;
              return (
                <tr key={e.id}>
                  <td className="whitespace-nowrap p-3">{e.date || "Date not provided"}</td>
                  <td className="max-w-64 p-3">
                    <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-800 marker:font-semibold marker:text-teal-700">
                      {parseExpenseDescriptions(e.description).map((item, index) => (
                        <li key={`${item}-${index}`} className="pl-1 leading-5">
                          {item}
                        </li>
                      ))}
                    </ol>
                    {e.is_new && (
                      <span className="mt-1 inline-flex rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-teal-800">
                        New
                      </span>
                    )}
                    <p className="mt-1 text-xs text-slate-500">{e.category}</p>
                  </td>
                  <td className="p-3">
                    {e.supplier || "—"}
                    <p className="mt-1 text-xs text-slate-500">
                      {e.invoice_number}
                    </p>
                  </td>
                  <td className="p-3">{e.method}</td>
                  <td className="p-3">{formatMoney(a.base)}</td>
                  <td className="p-3">{formatMoney(a.vat)}</td>
                  <td className="p-3 font-semibold">{formatMoney(a.gross)}</td>
                  <td className="p-3">
                    {formatMoney(e.refunded_amount ?? 0)}
                  </td>
                  <td className="p-3">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        aria-label={editable ? "Edit expense" : "Details"}
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-teal-700 transition-colors hover:bg-muted hover:text-foreground"
                        onClick={() => openExpense(e)}
                      >
                        {editable ? <Pencil size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                        {editable ? "Edit" : "Details"}
                      </button>
                      {editable && (
                        <GmeaConfirmButton
                          label="Delete expense"
                          triggerLabel="Delete"
                          triggerIcon={<Trash2 size={14} aria-hidden="true" />}
                          compactTrigger
                          danger
                          description="Remove this expense and recalculate the project totals?"
                          onConfirm={() =>
                            save({
                              kind: "delete",
                              entity: "expense",
                              id: e.id,
                            })
                          }
                        />
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {!visible.length && (
              <tr>
                <td colSpan={9} className="p-8 text-center text-slate-500">
                  No expenses found.
                </td>
              </tr>
            )}
          </tbody>
        </table></PhoneCards>
      </div>
      <Pagination {...pages} label="expenses" />
      {editor?.expense?.workbook_balance ? (
        <GmeaWorkbookBalanceDetails expense={editor.expense} onClose={() => setEditor(null)} />
      ) : editor && (
        <GmeaExpenseForm
          project={project}
          expenseOptions={expenseOptions}
          expense={editor.expense}
          readOnly={!canEdit}
          onClose={() => setEditor(null)}
        />
      )}
    </section>
  );
}
