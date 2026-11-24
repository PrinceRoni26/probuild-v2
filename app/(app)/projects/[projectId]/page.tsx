import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { getProjectWorkspace } from "@/features/projects/server/getProjectWorkspace";
import { resolveTab } from "@/features/projects/utils/projectStatus";
import { ProjectHeader } from "@/features/projects/components/ProjectHeader";
import { ProjectOverview } from "@/features/projects/components/ProjectOverview";
import { EstimateTab } from "@/features/estimates/components/EstimateTab";
import { PurchasesTab } from "@/features/purchasing/components/PurchasesTab";
import { getOpenSiteRequests } from "@/features/site-requests/server/getSiteRequests";
import { ProgressList } from "@/features/progress/components/ProgressList";
import { DocumentsList } from "@/features/documents/components/DocumentsList";
import { CostsTab } from "@/features/costs/components/CostsTab";
import { getCatalog } from "@/features/catalog/server/getCatalog";
import { toCents } from "@/lib/money";
import { currentSpentPct, progressSeries } from "@/features/progress/utils/progressSeries";

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const session = await requireRole("ceo", "engineer");
  const [{ projectId }, { tab: requestedTab }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) notFound();

  const workspace = await getProjectWorkspace(projectId, session);
  if (!workspace) notFound();
  const { project, viewer } = workspace;
  const tab = resolveTab(requestedTab, project.status);
  const names = Object.fromEntries(workspace.people.map((person) => [person.id, person.full_name]));
  const needsCatalog = tab === "estimate" && viewer.isEstimateEngineer && project.status === "planning";
  const catalog = needsCatalog ? await getCatalog({ activeOnly: true }) : [];
  const siteRequests = tab === "purchases" ? await getOpenSiteRequests([project.id]) : [];
  const baselineCents = workspace.approvedEstimate ? toCents(workspace.approvedEstimate.total) : 0;

  return (
    <>
      <ProjectHeader workspace={workspace} tab={tab} />
      {tab === "overview" ? <ProjectOverview workspace={workspace} /> : null}
      {tab === "estimate" ? <EstimateTab workspace={workspace} catalog={catalog} /> : null}
      {tab === "purchases" ? <PurchasesTab workspace={workspace} siteRequests={siteRequests} /> : null}
      {tab === "progress" ? (
        <ProgressList
          projectId={project.id}
          updates={workspace.progress}
          canEdit={viewer.isSiteEngineer && ["active", "on_hold"].includes(project.status)}
          names={names}
          series={progressSeries(workspace.progress, workspace.purchases, baselineCents)}
          spentPct={currentSpentPct(workspace.purchases, baselineCents)}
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
    </>
  );
}
