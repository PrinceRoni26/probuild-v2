import Link from "next/link";
import { StatusBadge } from "@/components/app/StatusBadge";
import { formatDate } from "@/lib/dates";
import { formatPesoValue } from "@/lib/money";
import { cn } from "@/lib/utils";
import { PROJECT_STATUS, TAB_LABELS, tabsForStatus, type WorkspaceTab } from "@/features/projects/utils/projectStatus";
import { ProjectActions } from "@/features/projects/components/ProjectActions";
import { NewPurchaseRequestButton } from "@/features/purchasing/components/NewPurchaseRequestButton";
import { plannedLineOptions } from "@/features/purchasing/utils/materialPlan";
import type { ProjectWorkspace } from "@/features/projects/server/getProjectWorkspace";

export function ProjectHeader({ workspace, tab }: { workspace: ProjectWorkspace; tab: WorkspaceTab }) {
  const { project, viewer, people } = workspace;
  const engineers = people.filter((person) => person.role === "engineer");
  const canRequest = viewer.role === "engineer" && viewer.isSiteEngineer && project.status === "active";
  const myRole = viewer.isSiteEngineer ? "site engineer" : viewer.isEstimateEngineer ? "estimate engineer" : null;

  return (
    <div className="grid gap-4 rounded-xl border bg-card px-5 pt-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href="/projects" className="text-sm text-muted-foreground hover:text-primary">
            ← {viewer.role === "engineer" ? "My projects" : "All projects"}
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold text-brand-deep">{project.name}</h1>
            <StatusBadge {...PROJECT_STATUS[project.status]} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {project.location}
            {project.client_name ? ` · ${project.client_name}` : ""} · {formatDate(project.start_date)} –{" "}
            {formatDate(project.end_date)}
            {viewer.role === "ceo" ? ` · Ceiling ${formatPesoValue(project.budget_ceiling)}` : myRole ? ` · You: ${myRole}` : ""}
          </p>
        </div>
        {canRequest ? (
          <NewPurchaseRequestButton projectId={project.id} projectName={project.name}
            plannedLines={plannedLineOptions(workspace.approvedEstimate?.boq ?? [], workspace.purchases)}
            purchasers={people.filter((person) => person.role === "purchaser")} />
        ) : null}
        {viewer.role === "ceo" && project.status !== "archived" ? (
          <ProjectActions project={project} engineers={engineers} />
        ) : null}
      </div>
      <nav aria-label="Project sections" className="-mx-1 flex gap-1 overflow-x-auto">
        {tabsForStatus(project.status, viewer.role).map((item) => (
          <Link
            key={item}
            aria-current={item === tab ? "page" : undefined}
            href={`/projects/${project.id}?tab=${item}`}
            className={cn(
              "border-b-2 px-3 py-3 text-sm whitespace-nowrap focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              // Only the current tab is underlined (no hover underline: on phones it sticks after a tap).
              item === tab ? "border-primary font-semibold text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {TAB_LABELS[item]}
          </Link>
        ))}
      </nav>
    </div>
  );
}
