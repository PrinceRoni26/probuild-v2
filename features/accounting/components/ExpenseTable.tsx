"use client";

import { useState } from "react";
import { voidExpenseAction } from "@/actions/accounting";
import { Button } from "@/components/ui/button";
import { ReasonDialog } from "@/components/app/ReasonDialog";
import { StatusBadge, type BadgeTone } from "@/components/app/StatusBadge";
import { useRunAction } from "@/components/app/useRunAction";
import { Pagination, usePagination } from "@/components/app/Pagination";
import { formatPesoValue } from "@/lib/money";
import { cn } from "@/lib/utils";
import { allocationText, sortExpenses, type LineLookup } from "@/features/accounting/utils/expenses";
import { expenseWhat, expenseWhen, shortPeriod, statusNote } from "@/features/accounting/utils/display";
import type { ExpenseStatus, ExpenseWithAllocations } from "@/types/app";
import { KindTag } from "@/features/accounting/components/KindTag";
import { openExpenseProof } from "@/features/accounting/components/ExpensesList";
import { useAccountingDialogs } from "@/features/accounting/components/AccountingDialogs";

export const TABLE_STATUS: Record<ExpenseStatus, { label: string; tone: BadgeTone }> = {
  submitted: { label: "With CEO", tone: "muted" },
  returned: { label: "Returned", tone: "danger" },
  approved: { label: "Approved", tone: "success" },
  voided: { label: "Voided", tone: "muted" },
};

const COLS = "lg:grid-cols-[8rem_minmax(0,1.3fr)_minmax(0,1fr)_8rem_11rem_9rem]";

/**
 * Expenses as a table (images 8 and 9). Returned rows are highlighted (Accounting must act);
 * voided rows stay, crossed out. Accounting fixes, edits or cancels entries not yet approved.
 */
export function ExpenseTable({ expenses, variant, lookup, role = "accounting" }: {
  expenses: ExpenseWithAllocations[];
  variant: "project" | "overhead";
  lookup?: LineLookup;
  /** Accounting fixes/edits/cancels open entries; the CEO voids approved ones. */
  role?: "accounting" | "ceo";
}) {
  const { openExpense } = useAccountingDialogs();
  const [cancelling, setCancelling] = useState<ExpenseWithAllocations | null>(null);
  const { pending, run } = useRunAction();
  const third = variant === "project" ? "Estimate line" : "Paid to";
  const sorted = sortExpenses(expenses);
  // Back to page 1 when the filter above changes the set of rows.
  const pages = usePagination(sorted, { resetKey: sorted.map((expense) => expense.id).join(",") });

  return (
    <>
      <div role="table" aria-label="Expenses" className="divide-y">
        <div role="row" className={cn("hidden px-4 py-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase lg:grid lg:gap-4", COLS)}>
          <span role="columnheader">{variant === "project" ? "Kind" : "Type"}</span>
          <span role="columnheader">{variant === "project" ? "What · when" : "What · period"}</span>
          <span role="columnheader">{third}</span>
          <span role="columnheader" className="text-right">Amount</span>
          <span role="columnheader">Status</span>
          <span role="columnheader">Proof</span>
        </div>
        {pages.pageItems.map((expense) => {
          const voided = expense.status === "voided";
          const returned = expense.status === "returned";
          const open = role === "accounting" && (returned || expense.status === "submitted");
          const ceoVoid = role === "ceo" && expense.status === "approved";
          const when = variant === "project" ? expenseWhen(expense) : shortPeriod(expense) ?? expenseWhen(expense);
          return (
            <div role="row" key={expense.id} id={`expense-${expense.expense_no}`}
              className={cn("grid gap-2 px-4 py-3 lg:items-center lg:gap-4", COLS, returned && "bg-attention/10")}>
              <div role="cell"><KindTag category={expense.category} /></div>
              <div role="cell" className="min-w-0">
                <p className={cn("font-medium", voided && "text-muted-foreground line-through")}>{expenseWhat(expense)}</p>
                <p className="text-sm text-muted-foreground">{when}</p>
              </div>
              <p role="cell" className="text-sm text-muted-foreground">
                {variant === "project" && lookup ? allocationText(expense, lookup) : expense.payee ?? "—"}
              </p>
              <p role="cell" className={cn("font-semibold tabular-nums lg:text-right", voided && "text-muted-foreground line-through")}>
                {formatPesoValue(expense.amount)}
              </p>
              <div role="cell" className="grid justify-items-start gap-0.5">
                <StatusBadge {...TABLE_STATUS[expense.status]} />
                <span className={cn("text-xs", returned ? "text-danger" : "text-muted-foreground")}>{statusNote(expense)}</span>
              </div>
              <div role="cell" className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {returned && role === "accounting" ? (
                  <button type="button" onClick={() => openExpense({ expense })}
                    className="text-sm font-semibold text-primary underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                    Fix and resubmit
                  </button>
                ) : null}
                <button type="button" onClick={() => openExpenseProof(expense.id)}
                  className="text-sm text-primary underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                  {returned && role === "accounting" ? "Proof" : expense.proof_file_name.replace(/\.[a-z0-9]+$/i, "")}
                </button>
                {open ? (
                  <span className="flex gap-1">
                    {!returned ? <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => openExpense({ expense })}>Edit</Button> : null}
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setCancelling(expense)}>Cancel</Button>
                  </span>
                ) : null}
                {ceoVoid ? <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setCancelling(expense)}>Void</Button> : null}
              </div>
            </div>
          );
        })}
      </div>
      <Pagination {...pages} label="expenses" />
      <ReasonDialog open={cancelling !== null} onOpenChange={(next) => !next && setCancelling(null)} requireReason destructive pending={pending}
        title={`${role === "ceo" ? "Void" : "Cancel"} expense #${cancelling?.expense_no}`}
        description="It stays in the list as voided and no longer counts."
        confirmLabel={role === "ceo" ? "Void expense" : "Cancel expense"}
        onConfirm={(reason) => (cancelling
          ? run(() => voidExpenseAction({ id: cancelling.id, version: cancelling.version, reason }), {
            success: role === "ceo" ? "Expense voided." : "Expense cancelled.", onSuccess: () => setCancelling(null),
          })
          : Promise.resolve(false))} />
    </>
  );
}
