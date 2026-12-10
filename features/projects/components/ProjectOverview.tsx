import { Notice, Stat } from "@/components/app/PageHeader";
import { StatStrip } from "@/components/app/StatStrip";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatPesoValue } from "@/lib/money";
import { personName } from "@/features/projects/utils/people";
import { projectDates } from "@/features/projects/utils/projectDates";
import type { ProjectWorkspace } from "@/features/projects/server/getProjectWorkspace";
import { buildCostSummary } from "@/features/costs/utils/costSummary";
import { formatPeso } from "@/lib/money";

function nextStepText(workspace: ProjectWorkspace): string | null {
  const { project, openEstimate, approvedEstimate, viewer } = workspace;
  if (project.status !== "planning") return null;
  if (openEstimate?.status === "submitted") {
    return viewer.role === "ceo"
      ? "The estimate is waiting for your review on the Estimate tab."
      : "The estimate is waiting for CEO review.";
  }
  if (openEstimate?.status === "returned") {
    return viewer.isEstimateEngineer
      ? "The CEO returned your estimate. Revise it on the Estimate tab and submit it again."
      : "The CEO returned the estimate. The estimate engineer needs to revise it.";
  }
  if (approvedEstimate) {
    return viewer.role === "ceo"
      ? "The estimate is approved. Activate the project and choose the site engineer."
      : "The estimate is approved. Waiting for the CEO to activate the project.";
  }
  return viewer.isEstimateEngineer
    ? "Your move: prepare the cost estimate on the Estimate tab, then submit it to the CEO."
    : "Waiting for the estimate engineer to prepare and submit the cost estimate.";
}

export function ProjectOverview({ workspace }: { workspace: ProjectWorkspace }) {
  const { project, people, progress, approvedEstimate, purchases } = workspace;
  const latest = progress.find((update) => !update.voided_at);
  const costs = buildCostSummary(project, approvedEstimate, purchases);
  const nextStep = nextStepText(workspace);

  return (
    <div className="grid gap-5">
      {nextStep ? <Notice>{nextStep}</Notice> : null}
      <StatStrip columns={2} items={[
        { label: "Schedule", value: projectDates(project.start_date, project.end_date) },
        { label: "Approved estimate", value: approvedEstimate ? formatPesoValue(approvedEstimate.total) : "—" },
        { label: "Actual spent", value: formatPeso(costs.actualCents) },
        { label: "Progress", value: latest ? `${Number(latest.overall_percent)}%` : "—" },
      ]} />
      <div className="hidden grid-cols-2 gap-3 sm:grid lg:grid-cols-4">
        <Stat label="Schedule" value={projectDates(project.start_date, project.end_date)} />
        <Stat label="Approved estimate" value={approvedEstimate ? formatPesoValue(approvedEstimate.total) : "—"} />
        <Stat label="Actual spent (received)" value={formatPeso(costs.actualCents)} />
        <Stat
          label="Progress"
          value={latest ? `${Number(latest.overall_percent)}%` : "—"}
          hint={latest ? `as of ${formatDate(latest.progress_date)}` : undefined}
        />
      </div>
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
        <dt className="text-muted-foreground">Estimator</dt>
        <dd>{personName(people, project.estimate_engineer_id)}</dd>
        <dt className="text-muted-foreground">Site engineer</dt>
        <dd>{personName(people, project.site_engineer_id)}</dd>
        <dt className="text-muted-foreground">Created by</dt>
        <dd>{personName(people, project.created_by)} · {formatDateTime(project.created_at)}</dd>
        {project.activated_at ? (
          <>
            <dt className="text-muted-foreground">Activated</dt>
            <dd>{formatDateTime(project.activated_at)}</dd>
          </>
        ) : null}
        {project.description ? (
          <>
            <dt className="text-muted-foreground">Description</dt>
            <dd className="whitespace-pre-wrap">{project.description}</dd>
          </>
        ) : null}
      </dl>
    </div>
  );
}
