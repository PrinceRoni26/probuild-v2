import { canEstimate, canRunSite, isEngineerRole } from "@/lib/auth/routeAccess";
import { BackLink } from "@/components/app/BackLink";
import { TabLink } from "@/components/app/PendingTabs";
import { StatusBadge } from "@/components/app/StatusBadge";
import { projectDates } from "@/features/projects/utils/projectDates";
import { PROJECT_STATUS, TAB_LABELS, tabsForStatus, type WorkspaceTab } from "@/features/projects/utils/projectStatus";
import { ProjectActions } from "@/features/projects/components/ProjectActions";
import { EditProjectButton } from "@/features/projects/components/EditProjectButton";
import { DeleteProjectButton } from "@/features/projects/components/DeleteProjectButton";
import { NewPurchaseRequestButton } from "@/features/purchasing/components/NewPurchaseRequestButton";
import { plannedLineOptions } from "@/features/purchasing/utils/materialPlan";
import type { ProjectWorkspace } from "@/features/projects/server/getProjectWorkspace";

export function ProjectHeader({ workspace, tab }: { workspace: ProjectWorkspace; tab: WorkspaceTab }) {
  const { project, viewer, people } = workspace;
  const estimators = people.filter((person) => canEstimate(person.role));
  const siteEngineers = people.filter((person) => canRunSite(person.role));
  const canRequest = canRunSite(viewer.role) && viewer.isSiteEngineer && project.status === "active";
  const myRole = viewer.isSiteEngineer ? "site engineer" : viewer.isEstimateEngineer ? "estimate engineer" : null;

  return (
    <div className="grid gap-4 rounded-xl border bg-card px-5 pt-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <BackLink href="/projects">{isEngineerRole(viewer.role) ? "My projects" : "All projects"}</BackLink>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold text-brand-deep">{project.name}</h1>
            <StatusBadge {...PROJECT_STATUS[project.status]} />
            {project.is_practice ? <StatusBadge label="Practice · only you see it" tone="info" /> : null}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {project.location}
            {project.client_name ? ` · ${project.client_name}` : ""}
            {` · ${projectDates(project.start_date, project.end_date)}`}
            {viewer.role !== "ceo" && myRole ? " · Assigned to you" : ""}
          </p>
        </div>
        {canRequest ? (
          <NewPurchaseRequestButton projectId={project.id} projectName={project.name}
            plannedLines={plannedLineOptions(workspace.approvedEstimate?.boq ?? [], workspace.purchases)}
            purchasers={people.filter((person) => person.role === "purchaser")} />
        ) : null}
        {viewer.role === "ceo" && project.status !== "archived" ? (
          <ProjectActions project={project} estimators={estimators} siteEngineers={siteEngineers} />
        ) : null}
        {canEstimate(viewer.role) && (viewer.isEstimateEngineer || project.created_by === viewer.userId) ? (
          <div className="flex flex-wrap gap-2">
            {viewer.isEstimateEngineer && !["completed", "archived"].includes(project.status) ? <EditProjectButton project={project} /> : null}
            {/* The estimator who created the project can erase it, at any stage (D-140). */}
            {project.created_by === viewer.userId ? <DeleteProjectButton projectId={project.id} projectName={project.name} /> : null}
          </div>
        ) : null}
      </div>
      <nav aria-label="Project sections" className="-mx-1 flex gap-1 overflow-x-auto">
        {tabsForStatus(project.status, viewer.role).map((item) => (
          <TabLink
            key={item}
            dataTour={`tab-${item}`}
            active={item === tab}
            href={`/projects/${project.id}?tab=${item}`}
            className="border-b-2 px-3 py-3 text-sm whitespace-nowrap focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            // Only the current tab is underlined (no hover underline: on phones it sticks after a tap).
            activeClassName="border-primary font-semibold text-primary"
            inactiveClassName="border-transparent text-muted-foreground hover:text-foreground"
          >
            {TAB_LABELS[item]}
          </TabLink>
        ))}
      </nav>
    </div>
  );
}
