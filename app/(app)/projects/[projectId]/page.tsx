import { canRunSite, ENGINEER_ROLES } from "@/lib/auth/routeAccess";
import { notFound } from "next/navigation";
import { PendingTabsProvider, TabPanel } from "@/components/app/PendingTabs";
import { TabContentSkeleton } from "@/components/app/PageSkeletons";
import { requireRole } from "@/lib/auth/session";
import { getProjectWorkspace } from "@/features/projects/server/getProjectWorkspace";
import { resolveTab } from "@/features/projects/utils/projectStatus";
import { ProjectHeader } from "@/features/projects/components/ProjectHeader";
import { ProjectOverview } from "@/features/projects/components/ProjectOverview";
import { EstimateTab } from "@/features/estimates/components/EstimateTab";
import { PurchasesTab } from "@/features/purchasing/components/PurchasesTab";
import { ProgressList } from "@/features/progress/components/ProgressList";
import { DocumentsList } from "@/features/documents/components/DocumentsList";
import { CostsTab } from "@/features/costs/components/CostsTab";
import { ExpensesTab } from "@/features/accounting/components/ExpensesTab";
import { getCatalog } from "@/features/catalog/server/getCatalog";
import { getMyFormulas } from "@/features/estimates/server/getMyFormulas";
import { toCents } from "@/lib/money";
import { currentSpentPct, progressSeries } from "@/features/progress/utils/progressSeries";

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const session = await requireRole("ceo", ...ENGINEER_ROLES, "accounting");
  const [{ projectId }, { tab: requestedTab }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) notFound();

  const workspace = await getProjectWorkspace(projectId, session);
  if (!workspace) notFound();
  const { project, viewer } = workspace;
  const tab = resolveTab(requestedTab, project.status, viewer.role);
  const names = Object.fromEntries(workspace.people.map((person) => [person.id, person.full_name]));
  // The estimator builds the estimate; the CEO may edit a submitted one before deciding (D-131).
  const needsCatalog = tab === "estimate" && project.status === "planning"
    && (viewer.isEstimateEngineer || (viewer.role === "ceo" && workspace.openEstimate?.status === "submitted"));
  const [catalog, formulas] = needsCatalog ? await Promise.all([getCatalog({ activeOnly: true }), getMyFormulas()]) : [[], []];
  const baselineCents = workspace.approvedEstimate ? toCents(workspace.approvedEstimate.total) : 0;

  return (
    <PendingTabsProvider>
      <ProjectHeader workspace={workspace} tab={tab} />
      <TabPanel currentHref={`/projects/${project.id}?tab=${tab}`} fallback={<TabContentSkeleton />}>
      {tab === "overview" ? <ProjectOverview workspace={workspace} /> : null}
      {tab === "estimate" ? <EstimateTab workspace={workspace} catalog={catalog} formulas={formulas} /> : null}
      {tab === "purchases" ? <PurchasesTab workspace={workspace} /> : null}
      {tab === "progress" ? (
        <ProgressList
          projectId={project.id}
          updates={workspace.progress}
          // Only the site engineer posts progress (D-132).
          canEdit={canRunSite(viewer.role) && viewer.isSiteEngineer && ["active", "on_hold"].includes(project.status)}
          names={names}
          series={progressSeries(workspace.progress, workspace.purchases, workspace.expenses, baselineCents)}
          spentPct={currentSpentPct(workspace.purchases, workspace.expenses, baselineCents)}
          withExpenses={viewer.role === "ceo"}
        />
      ) : null}
      {tab === "documents" ? (
        <DocumentsList
          projectId={project.id}
          documents={workspace.documents}
          canUpload={project.status !== "archived" && (viewer.role === "ceo" || viewer.isEstimateEngineer || viewer.isSiteEngineer)}
          viewerId={viewer.userId}
          isCeo={viewer.role === "ceo"}
          names={names}
        />
      ) : null}
      {tab === "costs" ? <CostsTab workspace={workspace} /> : null}
      {tab === "expenses" ? <ExpensesTab workspace={workspace} /> : null}
      </TabPanel>
    </PendingTabsProvider>
  );
}
