import { requireRole } from "@/lib/auth/session";
import { manilaToday } from "@/lib/dates";
import { PageHeader } from "@/components/app/PageHeader";
import { getExpenses } from "@/features/accounting/server/getExpenses";
import { AccountingDialogs } from "@/features/accounting/components/AccountingDialogs";
import { AddExpenseButton } from "@/features/accounting/components/AddExpenseButton";
import { CompanyOverhead, MonthPicker } from "@/features/accounting/components/CompanyOverhead";

/** Last 12 months plus any month that has entries, newest first. */
function monthOptions(today: string, withData: string[]) {
  const months = new Set(withData);
  const [year, month] = today.split("-").map(Number);
  for (let back = 0; back < 12; back += 1) {
    const date = new Date(Date.UTC(year, month - 1 - back, 1));
    months.add(date.toISOString().slice(0, 7));
  }
  return [...months].sort().reverse();
}

export default async function OverheadPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const session = await requireRole("accounting", "ceo");
  const [{ month: requested }, all] = await Promise.all([searchParams, getExpenses({ overhead: true })]);
  const today = manilaToday();
  const month = requested && /^\d{4}-\d{2}$/.test(requested) ? requested : today.slice(0, 7);
  // An overhead entry belongs to the month it was paid (its date), e.g. November's bill paid in December.
  const expenses = all.filter((expense) => expense.expense_date.slice(0, 7) === month);
  const role = session.profile.role === "ceo" ? "ceo" : "accounting";

  return (
    <AccountingDialogs projects={[]} expenses={[]}>
      <PageHeader title="Company overhead" description="Costs that belong to no project. Same rules: proof required, CEO approves."
        actions={
          <>
            <MonthPicker months={monthOptions(today, all.map((expense) => expense.expense_date.slice(0, 7)))} value={month} />
            {role === "accounting" ? <AddExpenseButton projectId={null} label="Add overhead" /> : null}
          </>
        } />
      <CompanyOverhead expenses={expenses} role={role} />
    </AccountingDialogs>
  );
}
