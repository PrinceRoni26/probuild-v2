"use client";

import { useState } from "react";
import { Paperclip } from "lucide-react";
import { voidExpenseAction } from "@/actions/accounting";
import { Button } from "@/components/ui/button";
import { ReasonDialog } from "@/components/app/ReasonDialog";
import { StatusBadge, type BadgeTone } from "@/components/app/StatusBadge";
import { useRunAction } from "@/components/app/useRunAction";
import { Pagination, usePagination } from "@/components/app/Pagination";
import { formatPesoValue } from "@/lib/money";
import { cn } from "@/lib/utils";
import { allocationText, sortExpenses, type LineLookup } from "@/features/accounting/utils/expenses";
import { expenseWhatOnly, expenseWhenOnly, statusNote } from "@/features/accounting/utils/display";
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

/** Always a table (owner, D-096). On narrow screens it scrolls sideways; the last column fits "Fix and resubmit" + "Cancel" on one line. */
// Inline style, not a generated Tailwind class: the columns must never fall back to one stacked column (D-096).
const COLS = { gridTemplateColumns: "6rem minmax(0,1.3fr) 6.5rem minmax(0,1fr) 7rem 8.5rem 12rem" } as const;

/** File name without its extension, e.g. "Official receipt BC-2026-1187". */
const proofLabel = (fileName: string) => fileName.replace(/\.[a-z0-9]+$/i, "");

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
      {/* Phones (D-117): one card per expense — what, amount, status, then one main button; the table from 640px up. */}
      <ul className="divide-y sm:hidden" aria-label="Expenses">
        {pages.pageItems.map((expense) => {
          const voided = expense.status === "voided";
          const returned = expense.status === "returned";
          const open = role === "accounting" && (returned || expense.status === "submitted");
          const ceoVoid = role === "ceo" && expense.status === "approved";
          const where = variant === "project" && lookup ? allocationText(expense, lookup) : expense.payee;
          return (
            <li key={expense.id} className={cn("grid gap-2 px-4 py-3", returned && "bg-attention/10")}>
              <div className="flex items-center justify-between gap-2">
                <KindTag category={expense.category} />
                <StatusBadge {...TABLE_STATUS[expense.status]} />
              </div>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className={cn("font-semibold break-words", voided && "text-muted-foreground line-through")}>{expenseWhatOnly(expense)}</p>
                  <p className="text-sm break-words text-muted-foreground">{[expenseWhenOnly(expense), where].filter(Boolean).join(" · ")}</p>
                </div>
                <p className={cn("shrink-0 font-semibold whitespace-nowrap tabular-nums", voided && "text-muted-foreground line-through")}>{formatPesoValue(expense.amount)}</p>
              </div>
              {returned ? <p className="text-sm text-danger">{statusNote(expense)}</p> : null}
              {returned && open ? <Button className="h-11 w-full" onClick={() => openExpense({ expense })}>Fix and resubmit</Button> : null}
              {!returned && open ? <Button variant="outline" className="h-11 w-full" onClick={() => openExpense({ expense })}>Edit</Button> : null}
              {ceoVoid ? <Button variant="outline" className="h-11 w-full" onClick={() => setCancelling(expense)}>Void</Button> : null}
              <div className="flex items-center justify-between gap-2">
                <button type="button" onClick={() => openExpenseProof(expense.id)} title={expense.proof_file_name}
                  aria-label={`Open proof: ${proofLabel(expense.proof_file_name)}`}
                  className="flex min-h-11 min-w-0 items-center gap-1.5 rounded-sm text-left text-sm text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                  <Paperclip aria-hidden className="size-3.5 shrink-0" />
                  <span className="truncate">{proofLabel(expense.proof_file_name)}</span>
                </button>
                {open ? <Button variant="ghost" className="shrink-0 text-muted-foreground" onClick={() => setCancelling(expense)}>Cancel</Button> : null}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="overflow-x-auto max-sm:hidden" style={{ contain: "inline-size" }}>
      <div role="table" aria-label="Expenses" style={{ minWidth: "58rem" }} className="divide-y">
        <div role="row" style={COLS} className="grid gap-3 px-4 py-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          <span role="columnheader">{variant === "project" ? "Kind" : "Type"}</span>
          <span role="columnheader">What</span>
          <span role="columnheader">{variant === "project" ? "When" : "Period"}</span>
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
          // Under "What": who was paid and the receipt no. (Operating expenses already has a Paid to column).
          const sub = (variant === "project" ? [expense.payee, expense.reference_no] : [expense.reference_no]).filter(Boolean).join(" · ");
          return (
            <div role="row" key={expense.id} id={`expense-${expense.expense_no}`}
              style={COLS} className={cn("grid items-center gap-3 px-4 py-3", returned && "bg-attention/10")}>
              <div role="cell"><KindTag category={expense.category} /></div>
              <div role="cell" className="min-w-0">
                <p className={cn("font-medium", voided && "text-muted-foreground line-through")}>{expenseWhatOnly(expense)}</p>
                {sub ? <p className="text-sm text-muted-foreground">{sub}</p> : null}
              </div>
              <p role="cell" className="text-sm tabular-nums">{expenseWhenOnly(expense)}</p>
              <p role="cell" className="text-sm text-muted-foreground">
                {variant === "project" && lookup ? allocationText(expense, lookup) : expense.payee ?? "—"}
              </p>
              <p role="cell" className={cn("text-right font-semibold tabular-nums", voided && "text-muted-foreground line-through")}>
                {formatPesoValue(expense.amount)}
              </p>
              <div role="cell" className="grid justify-items-start gap-0.5">
                <StatusBadge {...TABLE_STATUS[expense.status]} />
                <span className={cn("text-xs", returned ? "text-danger" : "text-muted-foreground")}>{statusNote(expense)}</span>
              </div>
              {/* Proof on top (one line, cut with …, full name on hover), buttons on one line under it. */}
              <div role="cell" className="grid min-w-0 justify-items-start gap-2">
                <button type="button" onClick={() => openExpenseProof(expense.id)} title={expense.proof_file_name}
                  aria-label={`Open proof: ${proofLabel(expense.proof_file_name)}`}
                  className="flex max-w-full min-w-0 items-center gap-1.5 rounded-sm text-left text-sm text-primary hover:underline hover:underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                  <Paperclip aria-hidden className="size-3.5 shrink-0" />
                  <span className="truncate">{proofLabel(expense.proof_file_name)}</span>
                </button>
                {open || ceoVoid ? (
                  <div className="flex shrink-0 gap-1.5">
                    {returned && open ? <Button size="sm" className="h-8" onClick={() => openExpense({ expense })}>Fix and resubmit</Button> : null}
                    {!returned && open ? <Button size="sm" variant="outline" className="h-8" onClick={() => openExpense({ expense })}>Edit</Button> : null}
                    {open ? <Button size="sm" variant="ghost" className="h-8 text-muted-foreground" onClick={() => setCancelling(expense)}>Cancel</Button> : null}
                    {ceoVoid ? <Button size="sm" variant="outline" className="h-8" onClick={() => setCancelling(expense)}>Void</Button> : null}
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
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
