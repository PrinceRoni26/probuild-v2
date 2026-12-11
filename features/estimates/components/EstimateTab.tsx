import { Download, Eye } from "lucide-react";
import { canEstimate, canRunSite } from "@/lib/auth/routeAccess";
import { EmptyState, Notice } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { formatDateTime } from "@/lib/dates";
import { personName } from "@/features/projects/utils/people";
import { ESTIMATE_STATUS } from "@/features/estimates/utils/estimateLines";
import { EstimateLinesTable } from "@/features/estimates/components/EstimateLinesTable";
import { QuotationSummary } from "@/features/estimates/components/QuotationSummary";
import { estimateMoney, estimateVat, vatText } from "@/features/estimates/utils/quotation";
import { EstimateEditor } from "@/features/estimates/components/EstimateEditor";
import { CeoEstimateReview } from "@/features/estimates/components/CeoEstimateReview";
import { EstimateWithdrawActions } from "@/features/estimates/components/EstimateWithdrawActions";
import type { EstimateWithItems, ProjectWorkspace } from "@/features/projects/server/getProjectWorkspace";
import type { CatalogItemRow, MaterialNoteRow } from "@/types/app";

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
        <PdfLinks href={`/projects/${workspace.project.id}/estimate-pdf?estimate=${estimate.id}`} />
      ) : null}
    </div>
  );
}

const LINK = "inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-sm font-medium text-primary hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/**
 * BOQ and DE PDFs, each with Preview and Download, kept on the heading's line (D-139).
 */
function PdfLinks({ href }: { href: string }) {
  const groups: [string, string, boolean][] = [["BOQ PDF", href, true], ["DE PDF", `${href}&detailed=1`, true]];
  return (
    <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1">
      {groups.map(([label, url, preview]) => (
        <div key={label} role="group" aria-label={label} className="flex items-center gap-1">
          <span className="mr-1 text-xs font-semibold text-muted-foreground">{label}</span>
          {preview ? (
            <a className={LINK} href={url} target="_blank" rel="noopener" aria-label={`Preview ${label}`}>
              <Eye className="size-4" aria-hidden /> Preview
            </a>
          ) : null}
          <a className={LINK} href={`${url}&download=1`} download aria-label={`Download ${label}`}>
            <Download className="size-4" aria-hidden /> Download
          </a>
        </div>
      ))}
    </div>
  );
}

// VAT is the estimate's own (D-130).
const vatLabel = (estimate: EstimateWithItems) => vatText(estimateVat(estimate));

function ReadOnlyEstimate({ estimate, workspace, title }: { estimate: EstimateWithItems; workspace: ProjectWorkspace; title: string }) {
  const money = estimateMoney(estimate);
  return (
    <section className="grid gap-3">
      <EstimateHeading estimate={estimate} workspace={workspace} title={title} />
      <QuotationSummary money={money} vatLabel={vatLabel(estimate)} />
      <EstimateLinesTable boq={estimate.boq} money={money} />
    </section>
  );
}

export function EstimateTab({ workspace, catalog, notes }: { workspace: ProjectWorkspace; catalog: CatalogItemRow[]; notes: MaterialNoteRow[] }) {
  const { project, openEstimate, approvedEstimate, viewer } = workspace;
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
          project={{ name: project.name, location: project.location, client: project.client_name, startDate: project.start_date, endDate: project.end_date }}
          preparedByName={personName(workspace.people, openEstimate?.created_by ?? viewer.userId)}
          estimate={openEstimate}
          seed={openEstimate ? null : approvedEstimate}
          catalog={catalog}
          notes={notes}
        />
      </section>,
    );
  } else if (openEstimate && (openEstimate.status === "submitted" || viewer.role === "ceo")) {
    const money = estimateMoney(openEstimate);
    const details = (
      <>
        <QuotationSummary money={money} vatLabel={vatLabel(openEstimate)} />
        <EstimateLinesTable boq={openEstimate.boq} money={money} />
      </>
    );
    const ceoReviews = viewer.role === "ceo" && openEstimate.status === "submitted" && project.status === "planning";
    sections.push(
      <section key="open" className="grid gap-3">
        <EstimateHeading estimate={openEstimate} workspace={workspace}
          title={openEstimate.status === "submitted" ? "Estimate under review" : "Estimate in progress"} />
        {openEstimate.notes ? <Notice>Estimator notes: {openEstimate.notes}</Notice> : null}
        {openEstimate.status === "returned" && openEstimate.return_reason ? <Notice tone="danger">Returned: {openEstimate.return_reason}</Notice> : null}
        {canEdit && openEstimate.status === "submitted" ? (
          <EstimateWithdrawActions estimateId={openEstimate.id} version={openEstimate.version} />
        ) : null}
        {ceoReviews ? (
          <CeoEstimateReview projectId={project.id} estimate={openEstimate} catalog={catalog} notes={notes}
            money={money} vatLabel={vatLabel(openEstimate)} replacesBaseline={Boolean(approvedEstimate)}
            engineers={workspace.people.filter((person) => canRunSite(person.role))}
            defaultSiteEngineerId={project.site_engineer_id}>
            {details}
          </CeoEstimateReview>
        ) : details}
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
