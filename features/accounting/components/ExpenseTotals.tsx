import { Stat } from "@/components/app/PageHeader";
import { formatPeso } from "@/lib/money";
import { CATEGORY_SHORT, expenseTotals } from "@/features/accounting/utils/expenses";
import type { ExpenseCategory, ExpenseWithAllocations } from "@/types/app";

/** Totals: approved (counts), waiting for the CEO, returned to Accounting, and approved by category. */
export function ExpenseTotals({ expenses, categories, forAccounting }: {
  expenses: ExpenseWithAllocations[];
  categories: readonly ExpenseCategory[];
  forAccounting: boolean;
}) {
  const totals = expenseTotals(expenses);
  const returned = expenses.filter((expense) => expense.status === "returned").length;
  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Approved — counts" value={formatPeso(totals.approvedCents)} hint="In cost tracking" />
        <Stat label="Waiting for the CEO" value={formatPeso(totals.waitingCents)} hint="Not counted yet" emphasis={!forAccounting && totals.waitingCents > 0} />
        <Stat label="Returned — fix" value={returned} hint={returned ? formatPeso(totals.returnedCents) : "Nothing returned"}
          emphasis={forAccounting && returned > 0} />
      </div>
      <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        {categories.map((category) => (
          <div key={category} className="flex gap-1.5">
            <dt className="text-muted-foreground">{CATEGORY_SHORT[category]}</dt>
            <dd className="font-semibold tabular-nums">{formatPeso(totals.byCategory.get(category) ?? 0)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
