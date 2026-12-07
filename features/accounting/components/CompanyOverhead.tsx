"use client";

import { usePendingNavigate } from "@/components/app/PendingTabs";
import { useState } from "react";
import { EmptyState, Stat } from "@/components/app/PageHeader";
import { NativeSelect } from "@/components/app/FormField";
import { formatPeso, toCents } from "@/lib/money";
import type { ExpenseCategory, ExpenseWithAllocations } from "@/types/app";
import { monthLabel } from "@/features/accounting/utils/display";
import { ExpenseTable } from "@/features/accounting/components/ExpenseTable";

/** Overhead tiles: 5 stored types shown as 4 (office supplies and other combined, D-048). */
const TILES: { label: string; categories: ExpenseCategory[] }[] = [
  { label: "Rent", categories: ["office_rent"] },
  { label: "Salaries", categories: ["admin_salaries"] },
  { label: "Utilities", categories: ["utilities"] },
  { label: "Supplies, other", categories: ["office_supplies", "other_overhead"] },
];

export function MonthPicker({ months, value }: { months: string[]; value: string }) {
  const navigate = usePendingNavigate();
  const [selected, setSelected] = useState(value); // shows the pick at once while it loads
  return (
    <label className="flex items-center gap-2 text-sm text-muted-foreground">
      Month
      <NativeSelect value={selected} className="h-10 w-auto font-semibold text-foreground"
        onChange={(event) => {
          setSelected(event.target.value);
          navigate(`/accounting/overhead?month=${event.target.value}`);
        }}>
        {months.map((month) => <option key={month} value={month}>{monthLabel(month)}</option>)}
      </NativeSelect>
    </label>
  );
}

/** Company overhead for one month (image 9): totals by type, then the list with status and proof. */
export function CompanyOverhead({ expenses, role }: { expenses: ExpenseWithAllocations[]; role: "accounting" | "ceo" }) {
  const total = (list: ExpenseWithAllocations[]) => list.reduce((sum, expense) => sum + toCents(expense.amount), 0);
  const by = (status: string, categories?: ExpenseCategory[]) =>
    total(expenses.filter((e) => e.status === status && (!categories || categories.includes(e.category))));

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Approved" value={formatPeso(by("approved"))}
          hint={by("submitted") > 0 ? `+ ${formatPeso(by("submitted"))} with CEO` : "Nothing waiting"} />
        {TILES.map((tile) => {
          const waiting = by("submitted", tile.categories);
          const returned = by("returned", tile.categories);
          return (
            <Stat key={tile.label} label={tile.label} value={formatPeso(by("approved", tile.categories))}
              hint={returned > 0 ? <span className="text-danger">{formatPeso(returned)} returned</span>
                : waiting > 0 ? `${formatPeso(waiting)} waiting` : undefined} />
          );
        })}
      </div>
      <section aria-label="Overhead expenses" className="rounded-xl border bg-card shadow-xs">
        {expenses.length === 0 ? (
          <div className="p-4"><EmptyState title="No overhead entered for this month." /></div>
        ) : <ExpenseTable expenses={expenses} variant="overhead" role={role} />}
      </section>
    </div>
  );
}
