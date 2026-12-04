"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import type { ExpenseCategory, ExpenseWithAllocations } from "@/types/app";
import type { ExpenseProject } from "@/features/accounting/server/getAccounting";
import type { UnpaidRow } from "@/features/accounting/utils/unpaid";
import { ExpenseFormDialog } from "@/features/accounting/components/ExpenseFormDialog";
import { UploadDocumentDialog } from "@/features/purchasing/components/UploadDocumentDialog";

/**
 * One place that opens Accounting's dialogs from any list: add/fix an expense, record a
 * supplier payment. Buttons call `useAccountingDialogs()`; the dialogs render here once.
 */

/** `projectId: null` opens company overhead; undefined lets Accounting pick the project. */
type ExpenseRequest = { expense?: ExpenseWithAllocations; projectId?: string | null; category?: ExpenseCategory };

type Api = {
  openExpense: (request?: ExpenseRequest) => void;
  openPayment: (row: UnpaidRow) => void;
};

const AccountingDialogsContext = createContext<Api | null>(null);

export function useAccountingDialogs() {
  const api = useContext(AccountingDialogsContext);
  if (!api) throw new Error("useAccountingDialogs must be used inside <AccountingDialogs>.");
  return api;
}

export function AccountingDialogs({ projects, expenses, children }: {
  /** Projects Accounting can add expenses to (with their estimate lines). */
  projects: ExpenseProject[];
  /** Expenses already loaded on the page (for the plan bar and suggested payroll period). */
  expenses: ExpenseWithAllocations[];
  children: ReactNode;
}) {
  const [expenseRequest, setExpenseRequest] = useState<ExpenseRequest | null>(null);
  const [payment, setPayment] = useState<UnpaidRow | null>(null);
  const overhead = expenseRequest?.expense
    ? expenseRequest.expense.project_id === null
    : expenseRequest?.projectId === null;

  return (
    <AccountingDialogsContext.Provider value={{ openExpense: (request = {}) => setExpenseRequest(request), openPayment: setPayment }}>
      {children}
      {expenseRequest ? (
        <ExpenseFormDialog
          scope={overhead ? { kind: "overhead" } : { kind: "project", projects, projectId: expenseRequest.projectId ?? null, expenses }}
          expense={expenseRequest.expense}
          initialCategory={expenseRequest.category}
          onClose={() => setExpenseRequest(null)} />
      ) : null}
      {payment ? (
        <UploadDocumentDialog order={payment.order} itemName={payment.request.item_name} unit={payment.request.unit}
          allowPo={false} onClose={() => setPayment(null)} />
      ) : null}
    </AccountingDialogsContext.Provider>
  );
}
