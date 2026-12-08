"use client";

import { useState } from "react";
import Link from "next/link";
import { FileText } from "lucide-react";
import { toast } from "sonner";
import { getExpenseProofUrlAction, voidExpenseAction } from "@/actions/accounting";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/app/PageHeader";
import { ReasonDialog } from "@/components/app/ReasonDialog";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useRunAction } from "@/components/app/useRunAction";
import { formatDate } from "@/lib/dates";
import { formatPesoValue } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  EXPENSE_STATUS, allocationText, expenseTitle, lineLookup, sortExpenses,
} from "@/features/accounting/utils/expenses";
import { ExpenseFormDialog, type ExpenseFormScope } from "@/features/accounting/components/ExpenseFormDialog";
import type { AppRole } from "@/lib/auth/routeAccess";
import type { ExpenseWithAllocations } from "@/types/app";
import { CATEGORY_LABELS } from "@/features/accounting/utils/expenses";
import { ListPagination, ListToolbar, NoMatches, useListView } from "@/components/app/ListControls";

export async function openExpenseProof(id: string) {
  const result = await getExpenseProofUrlAction({ id });
  if (!result.ok) toast.error(result.error);
  else window.open(result.data, "_blank", "noopener");
}

/** Expenses with status, category, estimate line, amount and proof. Accounting fixes/cancels; the CEO voids approved ones. */
export function ExpensesList({
  expenses, scope, role, canAdd,
}: {
  expenses: ExpenseWithAllocations[];
  scope: ExpenseFormScope;
  role: AppRole;
  canAdd: boolean;
}) {
  const [editing, setEditing] = useState<ExpenseWithAllocations | "new" | null>(null);
  const [voiding, setVoiding] = useState<ExpenseWithAllocations | null>(null);
  const { pending, run } = useRunAction();
  const lookup = lineLookup(scope.kind === "project" ? scope.projects.flatMap((project) => project.boq) : []);
  const isAccounting = role === "accounting";
  const sorted = sortExpenses(expenses);
  const view = useListView(sorted, {
    search: (expense) => [expenseTitle(expense), expense.payee, expense.reference_no, `#${expense.expense_no}`].join(" "),
    filters: {
      status: { label: "Status", allLabel: "All statuses", value: (expense) => expense.status,
        labels: Object.fromEntries(Object.entries(EXPENSE_STATUS).map(([key, meta]) => [key, meta.label])), order: Object.keys(EXPENSE_STATUS) },
      kind: { label: "Kind", allLabel: "All kinds", value: (expense) => expense.category, labels: CATEGORY_LABELS },
    },
  });

  return (
    <section aria-label="Expenses" className="rounded-xl border bg-card shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <h2 className="text-lg font-semibold text-brand-deep">Expenses</h2>
        {canAdd && isAccounting ? <Button onClick={() => setEditing("new")}>Add expense</Button> : null}
      </div>
      {sorted.length === 0 ? (
        <div className="p-4 pt-0">
          <EmptyState title="No expenses yet.">
            {isAccounting ? "Add one with its proof. It counts once the CEO approves it." : "Accounting adds expenses here; you approve them from the dashboard."}
          </EmptyState>
        </div>
      ) : (
        <>
        <ListToolbar view={view} placeholder="What, paid to, reference or #" className="px-4 pb-3" />
        {view.visible.length === 0 ? <div className="px-4 pb-4"><NoMatches view={view} /></div> : null}
        <ul className="divide-y border-t">
          {view.pages.pageItems.map((expense) => {
            const status = EXPENSE_STATUS[expense.status];
            const voided = expense.status === "voided";
            return (
              <li key={expense.id} id={`expense-${expense.expense_no}`}
                className={cn("grid gap-2 px-4 py-3 md:grid-cols-[minmax(0,1fr)_9rem_11rem] md:items-center", voided && "text-muted-foreground")}>
                <div className="min-w-0">
                  <p className="font-medium">
                    <span className="text-xs text-muted-foreground">#{expense.expense_no} · {formatDate(expense.expense_date)} · </span>
                    {expenseTitle(expense)}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {allocationText(expense, lookup)}
                    {expense.reference_no ? ` · Ref ${expense.reference_no}` : ""}
                    {expense.payee ? ` · ${expense.payee}` : ""}
                  </p>
                  {expense.status === "returned" && expense.return_reason ? <p className="text-sm text-danger">CEO: {expense.return_reason}</p> : null}
                  {voided && expense.void_reason ? <p className="text-sm">Voided: {expense.void_reason}</p> : null}
                  <button type="button" onClick={() => openExpenseProof(expense.id)}
                    className="mt-1 inline-flex items-center gap-1 text-sm text-primary underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                    <FileText aria-hidden className="size-3.5" /> {expense.proof_file_name}
                  </button>
                </div>
                <p className={cn("font-semibold tabular-nums md:text-right", voided && "line-through")}>{formatPesoValue(expense.amount)}</p>
                <div className="flex flex-wrap items-center gap-2 md:justify-end">
                  <StatusBadge {...status} />
                  {isAccounting && (expense.status === "submitted" || expense.status === "returned") ? (
                    <>
                      <Button size="sm" variant={expense.status === "returned" ? "default" : "outline"} onClick={() => setEditing(expense)}>
                        {expense.status === "returned" ? "Fix & resend" : "Edit"}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setVoiding(expense)}>Cancel</Button>
                    </>
                  ) : null}
                  {role === "ceo" && expense.status === "approved" ? (
                    <Button size="sm" variant="ghost" onClick={() => setVoiding(expense)}>Void</Button>
                  ) : null}
                  {role === "ceo" && expense.status === "submitted" ? (
                    <Link href="/dashboard" className="text-sm text-primary underline underline-offset-4">Review</Link>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="px-3"><ListPagination view={view} label="expenses" /></div>
        </>
      )}

      {editing ? (
        <ExpenseFormDialog scope={scope} expense={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />
      ) : null}
      <ReasonDialog open={voiding !== null} onOpenChange={(open) => !open && setVoiding(null)} requireReason destructive pending={pending}
        title={voiding?.status === "approved" ? `Void expense #${voiding?.expense_no}` : `Cancel expense #${voiding?.expense_no}`}
        description="It stays in the list as voided and no longer counts."
        confirmLabel={voiding?.status === "approved" ? "Void expense" : "Cancel expense"}
        onConfirm={(reason) => (voiding
          ? run(() => voidExpenseAction({ id: voiding.id, version: voiding.version, reason }), { success: "Expense voided.", onSuccess: () => setVoiding(null) })
          : Promise.resolve(false))} />
    </section>
  );
}
