import { Download, FileDown } from "lucide-react";
import { canEstimate, canRunSite } from "@/lib/auth/routeAccess";
import { EmptyState, Notice } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { formatDateTime } from "@/lib/dates";
import { toCents } from "@/lib/money";
import { personName } from "@/features/projects/utils/people";
import { ESTIMATE_STATUS } from "@/features/estimates/utils/estimateLines";
import { EstimateLinesTable } from "@/features/estimates/components/EstimateLinesTable";
import { QuotationSummary } from "@/features/estimates/components/QuotationSummary";
import { estimateMoney } from "@/features/estimates/utils/quotation";
import { EstimateEditor } from "@/features/estimates/components/EstimateEditor";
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
      {workspace.viewer.role === "ceo" || canEstimate(workspace.viewer.role) ? (
        <a className="ml-auto inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-2 hover:underline"
          href={`/projects/${workspace.project.id}/estimate-pdf?estimate=${estimate.id}`} target="_blank" rel="noopener">
          <FileDown className="size-4" aria-hidden /> BOQ PDF
        </a>
      ) : null}
      {workspace.viewer.role === "ceo" || canEstimate(workspace.viewer.role) ? (
        <a className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-2 hover:underline"
          href={`/projects/${workspace.project.id}/estimate-pdf?estimate=${estimate.id}&download=1`} download>
          <Download className="size-4" aria-hidden /> Download
        </a>
      ) : null}
    </div>
  );
}

const vatOf = (workspace: ProjectWorkspace) => ({ mode: workspace.project.vat_mode, rate: Number(workspace.project.vat_rate) });
const vatLabel = (workspace: ProjectWorkspace) =>
  workspace.project.vat_mode === "exclusive" ? "VAT exclusive" : workspace.project.vat_mode === "inclusive" ? `VAT ${Number(workspace.project.vat_rate)}% included` : "no VAT";

function ReadOnlyEstimate({ estimate, workspace, title }: { estimate: EstimateWithItems; workspace: ProjectWorkspace; title: string }) {
  const money = estimateMoney(estimate, vatOf(workspace));
  return (
    <section className="grid gap-3">
      <EstimateHeading estimate={estimate} workspace={workspace} title={title} />
      <QuotationSummary money={money} vatLabel={vatLabel(workspace)} />
      {estimate.files.length ? <EstimateFilesPanel estimateId={estimate.id} files={estimate.files} canEdit={false} systemTotalCents={toCents(estimate.total)} /> : null}
      <EstimateLinesTable boq={estimate.boq} money={money} />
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
        <EstimateEditor
          // Stable key: the editor autosaves and keeps its own state across saves (D-058).
          key="estimate-editor"
          projectId={project.id}
          estimate={openEstimate}
          seed={openEstimate ? null : approvedEstimate}
          catalog={catalog}
          ceilingCents={ceilingCents}
          vat={{ mode: project.vat_mode, rate: Number(project.vat_rate) }}
        />
      </section>,
    );
  } else if (openEstimate && (openEstimate.status === "submitted" || viewer.role === "ceo")) {
    const money = estimateMoney(openEstimate, vatOf(workspace));
    sections.push(
      <section key="open" className="grid gap-3">
        <EstimateHeading estimate={openEstimate} workspace={workspace}
          title={openEstimate.status === "submitted" ? "Estimate under review" : "Estimate in progress"} />
        {openEstimate.notes ? <Notice>Engineer notes: {openEstimate.notes}</Notice> : null}
        {openEstimate.status === "returned" && openEstimate.return_reason ? <Notice tone="danger">Returned: {openEstimate.return_reason}</Notice> : null}
        {viewer.role === "ceo" && openEstimate.status === "submitted" && project.status === "planning" ? (
          <EstimateReviewActions estimateId={openEstimate.id} version={openEstimate.version} money={money} vatLabel={vatLabel(workspace)}
            ceilingCents={ceilingCents} replacesBaseline={Boolean(approvedEstimate)}
            engineers={workspace.people.filter((person) => canRunSite(person.role))}
            defaultSiteEngineerId={project.site_engineer_id} />
        ) : null}
        {canEdit && openEstimate.status === "submitted" ? (
          <EstimateWithdrawActions estimateId={openEstimate.id} version={openEstimate.version} />
        ) : null}
        <QuotationSummary money={money} vatLabel={vatLabel(workspace)} ceilingCents={viewer.role === "ceo" ? ceilingCents : undefined} />
        {openEstimate.files.length ? <EstimateFilesPanel estimateId={openEstimate.id} files={openEstimate.files} canEdit={false} systemTotalCents={toCents(openEstimate.total)} /> : null}
        <EstimateLinesTable boq={openEstimate.boq} money={money} />
      </section>,
    );
  }

  if (approvedEstimate) {
    sections.push(<ReadOnlyEstimate key="approved" estimate={approvedEstimate} workspace={workspace} title="Approved estimate" />);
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
