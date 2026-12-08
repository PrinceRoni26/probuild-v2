import { PendingTabsProvider, TabPanel } from "@/components/app/PendingTabs";
import { TabContentSkeleton } from "@/components/app/PageSkeletons";
import { requireRole } from "@/lib/auth/session";
import { manilaToday } from "@/lib/dates";
import { PageHeader } from "@/components/app/PageHeader";
import { getExpenses, getOverheadMonths } from "@/features/accounting/server/getExpenses";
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

/** "2026-12" -> "2027-01-01". */
function nextMonthStart(month: string) {
  const [year, mm] = month.split("-").map(Number);
  return mm === 12 ? `${year + 1}-01-01` : `${year}-${String(mm + 1).padStart(2, "0")}-01`;
}

export default async function OverheadPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const session = await requireRole("accounting", "ceo");
  const { month: requested } = await searchParams;
  const today = manilaToday();
  const month = requested && /^\d{4}-\d{2}$/.test(requested) ? requested : today.slice(0, 7);
  // An overhead entry belongs to the month it was paid (its date), e.g. November's bill paid in December.
  // Only that month is read, not every overhead entry ever (D-053).
  const [expenses, usedMonths] = await Promise.all([
    getExpenses({ overhead: true, dateFrom: `${month}-01`, dateBefore: nextMonthStart(month) }),
    getOverheadMonths(),
  ]);
  const role = session.profile.role === "ceo" ? "ceo" : "accounting";

  return (
    <AccountingDialogs projects={[]} expenses={[]}>
      <PendingTabsProvider>
      <PageHeader title="Operating Expenses" description="Costs of running the company, not tied to a project: rent, salaries, utilities, supplies. Proof required, CEO approves."
        actions={
          <>
            <MonthPicker key={month} months={monthOptions(today, usedMonths)} value={month} />
            {role === "accounting" ? <AddExpenseButton projectId={null} label="Add operating expense" /> : null}
          </>
        } />
      <TabPanel currentHref={`/accounting/overhead?month=${month}`} fallback={<TabContentSkeleton variant="table" />}>
        <CompanyOverhead expenses={expenses} role={role} />
      </TabPanel>
      </PendingTabsProvider>
    </AccountingDialogs>
  );
}
