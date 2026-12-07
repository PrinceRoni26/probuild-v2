import { canEstimate, canRunSite } from "@/lib/auth/routeAccess";
import { EmptyState, Notice } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { formatDateTime } from "@/lib/dates";
import { toCents } from "@/lib/money";
import { personName } from "@/features/projects/server/getProjects";
import { ESTIMATE_STATUS } from "@/features/estimates/utils/estimateLines";
import { EstimateLinesTable } from "@/features/estimates/components/EstimateLinesTable";
import { EstimateEditor } from "@/features/estimates/components/EstimateEditor";
import { EstimateDraftSaverProvider } from "@/features/estimates/components/EstimateDraftSaver";
import { EstimateFilesPanel } from "@/features/estimates/components/EstimateFilesPanel";
import { EstimateReviewActions } from "@/features/estimates/components/EstimateReviewActions";
import { EstimateWithdrawActions } from "@/features/estimates/components/EstimateWithdrawActions";
import type { EstimateWithItems, ProjectWorkspace } from "@/features/projects/server/getProjectWorkspace";
import type { CatalogItemRow } from "@/types/app";

function EstimateHeading({ estimate, workspace, title }: { estimate: EstimateWithItems; workspace: ProjectWorkspace; title: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <h2 className="font-semibold">{title}</h2>
      <StatusBadge {...ESTIMATE_STATUS[estimate.status]} />
      <span className="text-xs text-muted-foreground">
        by {personName(workspace.people, estimate.created_by)}
        {estimate.submitted_at ? ` · submitted ${formatDateTime(estimate.submitted_at)}` : ""}
        {estimate.reviewed_at && estimate.status === "approved" ? ` · approved ${formatDateTime(estimate.reviewed_at)}` : ""}
      </span>
    </div>
  );
}

function ReadOnlyEstimate({ estimate, workspace, title }: { estimate: EstimateWithItems; workspace: ProjectWorkspace; title: string }) {
  return (
    <section className="grid gap-3">
      <EstimateHeading estimate={estimate} workspace={workspace} title={title} />
      <EstimateFilesPanel estimateId={estimate.id} files={estimate.files} canEdit={false} systemTotalCents={toCents(estimate.total)} />
      <EstimateLinesTable boq={estimate.boq} total={estimate.total} />
    </section>
  );
}

export function EstimateTab({ workspace, catalog }: { workspace: ProjectWorkspace; catalog: CatalogItemRow[] }) {
  const { project, openEstimate, approvedEstimate, viewer } = workspace;
  const ceilingCents = toCents(project.budget_ceiling);
  const canEdit = canEstimate(viewer.role) && viewer.isEstimateEngineer && project.status === "planning";
  const editing = canEdit && (!openEstimate || openEstimate.status !== "submitted");
  const sections = [];

  if (editing) {
    sections.push(
      <section key="editor" className="grid gap-3">
        <h2 className="font-semibold">
          {openEstimate ? "Your estimate" : approvedEstimate ? "Revise the approved estimate" : "Prepare the cost estimate"}
        </h2>
        {!openEstimate && approvedEstimate ? (
          <Notice>Starting a revision copies the approved BOQ. The approved estimate stays the baseline until the CEO approves the revision.</Notice>
        ) : null}
        <EstimateDraftSaverProvider>
        <EstimateFilesPanel
          estimateId={openEstimate?.id ?? null}
          files={openEstimate?.files ?? []}
          canEdit
          systemTotalCents={openEstimate ? toCents(openEstimate.total) : 0}
        />
        <EstimateEditor
          key={openEstimate ? `${openEstimate.id}-${openEstimate.version}` : "new"}
          projectId={project.id}
          estimate={openEstimate}
          seed={openEstimate ? null : approvedEstimate}
          catalog={catalog}
          ceilingCents={ceilingCents}
          hasWorkbook={Boolean(openEstimate?.files.some((file) => file.kind === "workbook"))}
        />
        </EstimateDraftSaverProvider>
      </section>,
    );
  } else if (openEstimate && (openEstimate.status === "submitted" || viewer.role === "ceo")) {
    sections.push(
      <section key="open" className="grid gap-3">
        <EstimateHeading estimate={openEstimate} workspace={workspace}
          title={openEstimate.status === "submitted" ? "Estimate under review" : "Estimate in progress"} />
        {openEstimate.notes ? <Notice>Engineer notes: {openEstimate.notes}</Notice> : null}
        {openEstimate.status === "returned" && openEstimate.return_reason ? <Notice tone="danger">Returned: {openEstimate.return_reason}</Notice> : null}
        {viewer.role === "ceo" && openEstimate.status === "submitted" && project.status === "planning" ? (
          <EstimateReviewActions estimateId={openEstimate.id} version={openEstimate.version} totalCents={toCents(openEstimate.total)}
            ceilingCents={ceilingCents} replacesBaseline={Boolean(approvedEstimate)}
            engineers={workspace.people.filter((person) => canRunSite(person.role))}
            defaultSiteEngineerId={project.site_engineer_id} />
        ) : null}
        {canEdit && openEstimate.status === "submitted" ? (
          <EstimateWithdrawActions estimateId={openEstimate.id} version={openEstimate.version} />
        ) : null}
        <EstimateFilesPanel estimateId={openEstimate.id} files={openEstimate.files} canEdit={false} systemTotalCents={toCents(openEstimate.total)} />
        <EstimateLinesTable boq={openEstimate.boq} total={openEstimate.total} />
      </section>,
    );
  }

  if (approvedEstimate) {
    sections.push(<ReadOnlyEstimate key="approved" estimate={approvedEstimate} workspace={workspace} title="Approved estimate (baseline)" />);
  }

  if (sections.length === 0) {
    return (
      <EmptyState title="No estimate yet.">
        {project.status === "planning"
          ? `Waiting for ${personName(workspace.people, project.estimate_engineer_id)} to prepare the estimate.`
          : "This project has no approved estimate."}
      </EmptyState>
    );
  }
  return <div className="grid gap-8">{sections}</div>;
}
