"use client";
import { withGmeaEntrySession } from "@/features/gmea-forms/components/GmeaEntrySession";

import { useId, useState } from "react";

import type { Expense, GmeaExpenseOptions, GmeaProject } from "@/features/gmea-projects/types";
import { EXPENSE_CATEGORIES, inputClass, today } from "@/features/gmea-projects/utils/gmeaConstants";
import { formatMoney, vatBreakdown } from "@/features/gmea-projects/utils/gmeaCalculations";
import { useGmeaMutation } from "@/features/gmea-projects/hooks/useGmeaMutation";
import GmeaDialog from "@/features/gmea-projects/components/GmeaDialog";
import GmeaExpenseItemsField from "@/features/gmea-projects/components/GmeaExpenseItemsField";
import { MoneyField, TextField } from "@/features/gmea-projects/components/GmeaFields";
import GmeaSavedInput from "@/features/gmea-inputs/components/GmeaSavedInput";
import GmeaExpenseWorkbookDetails from "@/features/gmea-projects/components/GmeaExpenseWorkbookDetails";

function GmeaExpenseForm({
  project,
  expenseOptions,
  expense,
  readOnly = false,
  onClose,
}: {
  project: GmeaProject;
  expenseOptions: GmeaExpenseOptions;
  expense?: Expense;
  readOnly?: boolean;
  onClose: () => void;
}) {
  const categoryId = useId();
  const notesId = useId();
  const [form, setForm] = useState<Expense>(() =>
    expense
      ? { ...expense, notes: expense.notes ?? "" }
      : {
          id: crypto.randomUUID(),
          date: today(),
          description: "",
          category: "Materials",
          supplier: "",
          invoice_number: "",
          invoice_name: "",
          amount: 0,
          refunded_amount: 0,
          vat_mode: "inclusive",
          vat_rate: 12,
          method: "",
          notes: "",
        },
  );
  const save = useGmeaMutation(project);

  function update<K extends keyof Expense>(key: K, value: Expense[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  let totals: ReturnType<typeof vatBreakdown> | null = null;
  try {
    totals = vatBreakdown(form.amount, form.vat_mode, form.vat_rate);
  } catch {}

  const amountLabel = form.vat_mode === "inclusive"
    ? "Amount (VAT-inclusive)"
    : form.vat_mode === "exclusive"
      ? "Amount (VAT-exclusive)"
      : "Amount";

  return (
    <GmeaDialog
      title="Expense details"
      description="Fill in the information below."
      onClose={onClose}
      wide
      onSave={readOnly ? undefined : () => save({ kind: "expense", value: form })}
      saveLabel={expense ? "Save changes" : "Add expense"}
    >
      <fieldset disabled={readOnly} className="min-w-0">
        <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            <TextField label="Expense date *" type="date" required value={form.date} onChange={(event) => update("date", event.target.value)} />

            <div className="sm:col-span-1 lg:col-span-2">
              <GmeaExpenseItemsField value={form.description} onChange={(value) => update("description", value)} />
            </div>

            <div className="space-y-1.5 text-sm font-medium text-slate-700">
              <label htmlFor={categoryId} className="block">Category *</label>
              <div className="relative">
                <select required id={categoryId} className={inputClass} value={form.category} onChange={(event) => update("category", event.target.value)}>
                  {EXPENSE_CATEGORIES.map((category) => <option key={category}>{category}</option>)}
                </select>
              </div>
            </div>

            <GmeaSavedInput field="suppliers" label="Supplier / vendor" controlClassName={inputClass} fieldClassName="space-y-1.5 text-sm font-medium text-slate-700" initialOptions={expenseOptions.suppliers} maxLength={200} readOnly={readOnly} value={form.supplier} onChange={(value) => update("supplier", value)} />
            <MoneyField label="Amount (PHP) *" required value={form.amount} onValueChange={(value) => update("amount", value)} />
            <GmeaSavedInput field="methods" label="Payment method *" controlClassName={inputClass} fieldClassName="space-y-1.5 text-sm font-medium text-slate-700" initialOptions={expenseOptions.methods} placeholder="Search or enter a payment method" readOnly={readOnly} required maxLength={100} value={form.method} onChange={(value) => update("method", value)} />
            <TextField label="OR / invoice number" maxLength={100} value={form.invoice_number} onChange={(event) => update("invoice_number", event.target.value)} />
            <GmeaSavedInput field="invoiceNames" label="Invoice issued to" controlClassName={inputClass} fieldClassName="space-y-1.5 text-sm font-medium text-slate-700" initialOptions={expenseOptions.invoiceNames} maxLength={200} readOnly={readOnly} value={form.invoice_name} onChange={(value) => update("invoice_name", value)} />
            <MoneyField label="Refunded Sir Edward (PHP)" value={form.refunded_amount} onValueChange={(value) => update("refunded_amount", value)} />

            <div className="space-y-1.5 text-sm font-medium text-slate-700">
              <label htmlFor={`${categoryId}-vat`} className="block">VAT treatment *</label>
              <select
                required
                id={`${categoryId}-vat`}
                className={inputClass}
                value={form.vat_mode}
 onChange={(event) => {
                  const vat_mode = event.target.value as Expense["vat_mode"];
                  setForm((current) => ({ ...current, vat_mode, vat_rate: vat_mode === "off" ? 0 : 12 }));
                }}
              >
                <option value="off">No VAT</option>
                <option value="inclusive">12% VAT included</option>
                <option value="exclusive">Add 12% VAT</option>
              </select>
            </div>

            <div className="space-y-1.5 text-sm font-medium text-slate-700">
              <label htmlFor={notesId} className="block">Notes <span className="font-normal text-slate-500">(optional)</span></label>
              <input id={notesId} className={inputClass} maxLength={1000} placeholder="Add a short note" value={form.notes} onChange={(event) => update("notes", event.target.value)} />
            </div>

            <section className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 sm:col-span-2 sm:grid-cols-2 lg:col-span-3 lg:grid-cols-4">
              <div><p className="text-[11px] text-slate-500">{amountLabel}</p><p className="mt-1 text-sm font-semibold text-slate-900">{formatMoney((form.vat_mode === "exclusive" ? totals?.base : totals?.gross) ?? null)}</p></div>
              <div><p className="text-[11px] text-slate-500">VAT ({form.vat_rate}%)</p><p className="mt-1 text-sm font-semibold text-slate-900">{formatMoney(totals?.vat ?? null)}</p></div>
              <div><p className="text-[11px] text-slate-500">VAT excluded</p><p className="mt-1 text-sm font-semibold text-slate-900">{formatMoney(totals?.base ?? null)}</p></div>
              <div><p className="text-[11px] font-medium text-slate-600">Total expense</p><p className="mt-1 text-base font-bold text-slate-950">{formatMoney(totals?.gross ?? null)}</p></div>
            </section>
        </div>
      </fieldset>
      {expense && <GmeaExpenseWorkbookDetails expense={expense} />}
    </GmeaDialog>
  );
}

export default withGmeaEntrySession(GmeaExpenseForm, ["expense"]);
