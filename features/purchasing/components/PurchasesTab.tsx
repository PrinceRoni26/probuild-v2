import { EmptyState, Notice, Stat } from "@/components/app/PageHeader";
import { manilaToday } from "@/lib/dates";
import { buildMaterialPlan, plannedLineOptions as linesFor, planStats } from "@/features/purchasing/utils/materialPlan";
import { RequestCard } from "@/features/purchasing/components/RequestCard";
import { MaterialPlan } from "@/features/purchasing/components/MaterialPlan";
import type { PlannedLineOption } from "@/features/purchasing/components/PurchaseRequestDialog";
import type { ProjectWorkspace } from "@/features/projects/server/getProjectWorkspace";
import { SiteRequestsPanel } from "@/features/site-requests/components/SiteRequestsPanel";
import type { SiteRequestWithLines } from "@/features/site-requests/types";

export function plannedLineOptions(workspace: ProjectWorkspace): PlannedLineOption[] {
  return linesFor(workspace.approvedEstimate?.boq ?? [], workspace.purchases);
}

export function PurchasesTab({ workspace, siteRequests = [] }: { workspace: ProjectWorkspace; siteRequests?: SiteRequestWithLines[] }) {
  const { project, viewer, purchases, people } = workspace;
  const isSite = viewer.role === "engineer" && viewer.isSiteEngineer;
  const canAct = isSite && ["active", "on_hold"].includes(project.status);
  const plannedLines = plannedLineOptions(workspace);
  const lines = buildMaterialPlan(workspace.approvedEstimate?.boq ?? [], purchases, manilaToday());
  const stats = planStats(lines);
  const purchaseViewer = { role: viewer.role, userId: viewer.userId, isSiteEngineer: viewer.isSiteEngineer, projectStatus: project.status };
  const purchasers = people.filter((person) => person.role === "purchaser");

  return (
    <div className="grid gap-4">
      {project.status === "on_hold" ? (
        <Notice tone="warning">This project is on hold. You can still record deliveries; new requests and CEO approvals resume when it is active again.</Notice>
      ) : null}
      <SiteRequestsPanel requests={siteRequests} projectId={project.id} projectName={project.name}
        plannedLines={plannedLines} purchasers={purchasers} canAct={isSite && project.status === "active"} />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Needs you" value={stats.needsYou} emphasis={isSite && stats.needsYou > 0}
          hint={<span className={stats.needsYou ? "text-warning" : ""}>{stats.needsText}</span>} />
        <Stat label="Not requested yet" value={`${stats.notRequested} ${stats.notRequested === 1 ? "line" : "lines"}`}
          hint={stats.nextNeeded ? `Next: ${stats.nextNeeded}` : "Everything requested"} />
        <Stat label="In progress" value={`${stats.inProgress} ${stats.inProgress === 1 ? "line" : "lines"}`} hint="With the CEO or purchaser" />
        <Stat label="Fully received" value={`${stats.fullyReceived} ${stats.fullyReceived === 1 ? "line" : "lines"}`} hint={`of ${stats.purchasable} purchasable lines`} />
      </div>

      {lines.length === 0 ? (
        <EmptyState title="No materials to buy yet.">Materials appear here once the estimate is approved.</EmptyState>
      ) : (
        <MaterialPlan lines={lines} projectId={project.id} projectName={project.name} plannedLines={plannedLines} purchasers={purchasers} canAct={canAct} />
      )}

      {purchases.length ? (
        <details className="group rounded-xl border bg-card shadow-xs">
          <summary className="flex min-h-12 items-center justify-between px-4 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            Request history ({purchases.length})
            <span className="text-xs font-normal text-muted-foreground group-open:hidden">Show every request and order</span>
          </summary>
          <div className="grid gap-3 border-t p-4">
            {purchases.map((request) => (
              <RequestCard key={request.id} request={request} viewer={purchaseViewer} people={people} plannedLines={plannedLines} />
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}
