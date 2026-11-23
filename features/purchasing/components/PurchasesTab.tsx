import { EmptyState, Notice } from "@/components/app/PageHeader";
import { RequestCard } from "@/features/purchasing/components/RequestCard";
import { NewPurchaseRequestButton } from "@/features/purchasing/components/NewPurchaseRequestButton";
import type { PlannedLineOption } from "@/features/purchasing/components/PurchaseRequestDialog";
import type { ProjectWorkspace } from "@/features/projects/server/getProjectWorkspace";
import type { RequestWithOrders } from "@/types/app";

const NOT_PURCHASED = new Set(["labor", "subcontract"]);

/** Estimate quantity already taken by a request (closed requests only count what was ordered). */
function quantityUsed(request: RequestWithOrders) {
  if (request.status === "cancelled") return 0;
  if (request.status === "closed") {
    return request.orders.filter((order) => order.status !== "cancelled").reduce((sum, order) => sum + Math.round(Number(order.quantity) * 100), 0);
  }
  return Math.round(Number(request.quantity) * 100);
}

export function plannedLineOptions(workspace: ProjectWorkspace): PlannedLineOption[] {
  const boq = workspace.approvedEstimate?.boq ?? [];
  return boq.flatMap((item) =>
    item.lines
      .filter((line) => !NOT_PURCHASED.has(line.category))
      .map((line) => {
        const used = workspace.purchases
          .filter((request) => request.estimate_item_id === line.id)
          .reduce((sum, request) => sum + quantityUsed(request), 0);
        return {
          id: line.id,
          label: `${item.item_no} ${item.scope} · ${line.description}`,
          unit: line.unit,
          remaining: (Math.round(Number(line.quantity) * 100) - used) / 100,
        };
      }),
  );
}

export function PurchasesTab({ workspace }: { workspace: ProjectWorkspace }) {
  const { project, viewer, purchases, people } = workspace;
  const canRequest = viewer.role === "engineer" && viewer.isSiteEngineer && project.status === "active";
  const plannedLines = plannedLineOptions(workspace);
  const purchaseViewer = { role: viewer.role, userId: viewer.userId, isSiteEngineer: viewer.isSiteEngineer, projectStatus: project.status };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          The CEO approves each request. The purchaser can buy it in parts. An order needs CEO price approval only for the
          first price, a higher price, or more than the approved quantity.
        </p>
        {canRequest ? (
          <NewPurchaseRequestButton projectId={project.id} plannedLines={plannedLines}
            purchasers={people.filter((person) => person.role === "purchaser")} />
        ) : null}
      </div>
      {project.status === "on_hold" ? (
        <Notice tone="warning">This project is on hold. New requests and CEO approvals resume when it is active again.</Notice>
      ) : null}
      {purchases.length === 0 ? (
        <EmptyState title="No purchase requests yet.">
          {canRequest ? "Request materials from the approved estimate." : "The site engineer creates purchase requests."}
        </EmptyState>
      ) : (
        purchases.map((request) => (
          <RequestCard key={request.id} request={request} viewer={purchaseViewer} people={people} plannedLines={plannedLines} />
        ))
      )}
    </div>
  );
}
