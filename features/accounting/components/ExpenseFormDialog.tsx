"use client";

import { saveExpenseAction } from "@/actions/accounting";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/app/FormField";
import { Notice } from "@/components/app/PageHeader";
import { ResponsiveSheet } from "@/components/app/ResponsiveSheet";
import { useRunAction } from "@/components/app/useRunAction";
import { manilaToday } from "@/lib/dates";
import { DocumentFileField } from "@/features/purchasing/components/DocumentFileField";
import { useExpenseForm, type ExpenseFormScope } from "@/features/accounting/hooks/useExpenseForm";
import { ExpenseKindPicker, LaborFields, OtherFields, ProjectSelect } from "@/features/accounting/components/ExpenseFields";
import type { ExpenseCategory, ExpenseWithAllocations } from "@/types/app";

export type { ExpenseFormScope };

/**
 * Add or fix an expense (images 5–6). Kind first; labor asks for the payroll period,
 * workers and total; other kinds for the estimate line, payee and receipt. Proof is
 * required on new ones; on a fix it is optional (keeps the old file). Goes to the CEO.
 */
export function ExpenseFormDialog({ scope, expense, initialCategory, onClose }: {
  scope: ExpenseFormScope;
  expense?: ExpenseWithAllocations;
  initialCategory?: ExpenseCategory;
  onClose: () => void;
}) {
  const form = useExpenseForm(scope, expense, initialCategory);
  const { pending, run } = useRunAction();
  const today = manilaToday();
  const overhead = scope.kind === "overhead";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (expense) {
      data.set("id", expense.id);
      data.set("version", String(expense.version));
    }
    data.set("category", form.category);
    data.set("amount", (form.amountCents / 100).toFixed(2));
    data.set("allocations", JSON.stringify(form.allocations()));
    if (!overhead) data.set("projectId", form.projectId);
    if (form.isLabor) data.set("expenseDate", form.laborDate);
    const ok = await run(() => saveExpenseAction(data), {
      success: expense ? "Expense sent back to the CEO." : "Expense sent to the CEO for approval.",
    });
    if (ok) onClose();
  }

  const proofLabel = form.isLabor ? "Payroll summary" : overhead ? "Receipt, bill or payroll summary" : "Invoice or official receipt";
  return (
    <ResponsiveSheet onClose={onClose} dismissible={!pending}
      title={expense ? `Fix expense #${expense.expense_no}` : overhead ? "Add operating expense" : "Add project expense"}
      description="It counts in costs after the CEO approves it."
      footer={
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>Cancel</Button>
          <Button type="submit" form="expense-form" loading={pending}>{pending ? "Sending…" : "Send to CEO"}</Button>
        </div>
      }>
      <form id="expense-form" onSubmit={submit} className="grid gap-4">
        {expense?.status === "returned" && expense.return_reason ? <Notice tone="danger">CEO: {expense.return_reason}</Notice> : null}
        <ExpenseKindPicker form={form} locked={false} />
        {!overhead ? <ProjectSelect form={form} locked={Boolean(expense)} /> : null}
        {form.isLabor ? <LaborFields form={form} /> : <OtherFields form={form} expense={expense} today={today} overhead={overhead} />}

        {expense ? (
          <details className="rounded-lg border px-3 py-2 text-sm">
            <summary className="cursor-pointer font-medium">Replace the proof file (current: {expense.proof_file_name})</summary>
            <div className="pt-3"><DocumentFileField id="expense-file" label={`New ${proofLabel.toLowerCase()}`} optional /></div>
          </details>
        ) : (
          <DocumentFileField id="expense-file" label={`${proofLabel} (required)`} />
        )}

        <FormField label="Notes for the CEO (optional)" htmlFor="expense-notes">
          <Textarea id="expense-notes" name="notes" maxLength={1000} defaultValue={expense?.notes ?? ""} />
        </FormField>
      </form>
    </ResponsiveSheet>
  );
}
