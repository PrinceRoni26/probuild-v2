import { PendingTabsProvider, TabPanel } from "@/components/app/PendingTabs";
import { TabContentSkeleton } from "@/components/app/PageSkeletons";
import { requireRole } from "@/lib/auth/session";
import { manilaToday } from "@/lib/dates";
import { EmptyState, PageHeader } from "@/components/app/PageHeader";
import { getExpenseProjects } from "@/features/accounting/server/getAccounting";
import { getExpenses } from "@/features/accounting/server/getExpenses";
import { AccountingDialogs } from "@/features/accounting/components/AccountingDialogs";
import { AddExpenseButton } from "@/features/accounting/components/AddExpenseButton";
import { ProjectExpenses, ProjectPicker } from "@/features/accounting/components/ProjectExpenses";

export default async function ProjectExpensesPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  await requireRole("accounting");
  const [{ project: requested }, projects] = await Promise.all([searchParams, getExpenseProjects()]);
  const project = projects.find((entry) => entry.id === requested) ?? projects.find((entry) => entry.status === "active") ?? projects[0];
  const expenses = project ? await getExpenses({ projectId: project.id }) : [];

  return (
    <AccountingDialogs projects={projects} expenses={expenses}>
      <PendingTabsProvider>
      <PageHeader title="Project Expenses"
        description={project ? <ProjectPicker key={project.id} projects={projects} value={project.id} /> : null}
        actions={project?.hasEstimate ? <AddExpenseButton projectId={project.id} /> : null} />
      <TabPanel currentHref={project ? `/accounting/expenses?project=${project.id}` : "/accounting/expenses"} fallback={<TabContentSkeleton variant="table" />}>
        {project ? <ProjectExpenses project={project} expenses={expenses} today={manilaToday()} /> : (
          <EmptyState title="No projects to show.">Expenses can be added once a project is active.</EmptyState>
        )}
      </TabPanel>
      </PendingTabsProvider>
    </AccountingDialogs>
  );
}
