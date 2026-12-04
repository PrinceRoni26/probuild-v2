"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAccountingDialogs } from "@/features/accounting/components/AccountingDialogs";

/** "+ Add expense" (project; Accounting picks it) or "+ Add overhead" (`projectId: null`). */
export function AddExpenseButton({ projectId, label = "Add expense" }: { projectId?: string | null; label?: string }) {
  const { openExpense } = useAccountingDialogs();
  return (
    <Button onClick={() => openExpense({ projectId })}>
      <Plus aria-hidden className="size-4" /> {label}
    </Button>
  );
}
