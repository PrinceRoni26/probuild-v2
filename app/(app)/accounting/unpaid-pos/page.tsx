import { requireRole } from "@/lib/auth/session";
import { PageHeader } from "@/components/app/PageHeader";
import { getUnpaidPos } from "@/features/accounting/server/getAccounting";
import { AccountingDialogs } from "@/features/accounting/components/AccountingDialogs";
import { UnpaidPos } from "@/features/accounting/components/UnpaidPos";

export default async function UnpaidPosPage() {
  await requireRole("accounting");
  const { today, rows, projects } = await getUnpaidPos();
  return (
    <AccountingDialogs projects={[]} expenses={[]}>
      <PageHeader title="Unpaid POs" description="What we still owe suppliers, by project. Every PO already counts as a project expense." />
      <UnpaidPos rows={rows} projectNames={projects} today={today} />
    </AccountingDialogs>
  );
}
