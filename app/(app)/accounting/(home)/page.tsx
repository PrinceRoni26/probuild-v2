import { requireRole } from "@/lib/auth/session";
import { PageHeader } from "@/components/app/PageHeader";
import { getThingsToDo } from "@/features/accounting/server/getAccounting";
import { thingsToDo } from "@/features/accounting/utils/thingsToDo";
import { AccountingDialogs } from "@/features/accounting/components/AccountingDialogs";
import { AddExpenseButton } from "@/features/accounting/components/AddExpenseButton";
import { ThingsToDo } from "@/features/accounting/components/ThingsToDo";

export default async function AccountingPage() {
  await requireRole("accounting");
  const { today, expenses, unpaid, projects, names } = await getThingsToDo();
  const data = thingsToDo({ expenses, unpaid, projects, today });
  return (
    <AccountingDialogs projects={projects} expenses={expenses}>
      <PageHeader title="Things to Do" description="Fix what the CEO returned, pay suppliers on time, and keep labor up to date."
        actions={<AddExpenseButton />} />
      <ThingsToDo data={data} projectNames={names} today={today} />
    </AccountingDialogs>
  );
}
