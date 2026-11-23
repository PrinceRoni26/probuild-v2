import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { EmptyState, PageHeader, SectionTitle, Stat } from "@/components/app/PageHeader";
import { AttentionCount, StatusBadge } from "@/components/app/StatusBadge";
import { formatDateTime } from "@/lib/dates";
import { formatPesoValue } from "@/lib/money";
import { getPeople, getProjectList, personName } from "@/features/projects/server/getProjects";
import { getPendingEstimates } from "@/features/estimates/server/getPendingEstimates";
import { getPurchaseRequests } from "@/features/purchasing/server/getPurchaseQueues";
import { RequestCard } from "@/features/purchasing/components/RequestCard";
import { PROJECT_STATUS } from "@/features/projects/utils/projectStatus";
import type { RequestWithOrders } from "@/types/app";

export default async function CeoDashboardPage() {
  const session = await requireRole("ceo");
  const [projects, people, estimates, { requests, projects: projectRefs }] = await Promise.all([
    getProjectList(),
    getPeople(),
    getPendingEstimates(),
    getPurchaseRequests({ statuses: ["submitted", "approved"] }),
  ]);
  const requestApprovals = requests.filter((request) => request.status === "submitted");
  const priceApprovals = requests.filter((request) => request.orders.some((order) => order.status === "price_pending"));
  const count = (status: string) => projects.filter((project) => project.status === status).length;
  const waiting = estimates.length + requestApprovals.length + priceApprovals.length;

  const card = (request: RequestWithOrders) => {
    const project = projectRefs.get(request.project_id);
    return (
      <RequestCard
        key={request.id}
        request={request}
        people={people}
        projectName={project?.name}
        viewer={{ role: "ceo", userId: session.userId, isSiteEngineer: false, projectStatus: project?.status ?? "active" }}
      />
    );
  };

  return (
    <>
      <PageHeader title="Dashboard" description="Everything waiting for your approval." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Planning" value={count("planning")} />
        <Stat label="Active" value={count("active")} />
        <Stat label="On hold" value={count("on_hold")} />
        <Stat label="Waiting for you" value={waiting} emphasis={waiting > 0} hint={waiting > 0 ? "Approvals below" : "All caught up"} />
      </div>

      <section className="grid gap-3">
        <SectionTitle aside={<AttentionCount count={estimates.length} />}>Estimates to review</SectionTitle>
        {estimates.length === 0 ? <EmptyState title="No estimates waiting." /> : (
          <ul className="divide-y rounded-xl border bg-card shadow-xs">
            {estimates.map((estimate) => (
              <li key={estimate.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div>
                  <Link href={`/projects/${estimate.project_id}?tab=estimate`} className="font-medium hover:text-primary hover:underline">{estimate.projectName}</Link>
                  <p className="text-xs text-muted-foreground">
                    {personName(people, estimate.created_by)} · submitted {formatDateTime(estimate.submitted_at)}
                  </p>
                </div>
                <span className="font-medium tabular-nums">{formatPesoValue(estimate.total)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid gap-3">
        <SectionTitle aside={<AttentionCount count={requestApprovals.length} />}>Purchase requests to approve</SectionTitle>
        {requestApprovals.length === 0 ? <EmptyState title="No requests waiting." /> : requestApprovals.map(card)}
      </section>

      <section className="grid gap-3">
        <SectionTitle aside={<AttentionCount count={priceApprovals.length} />}>Order prices to approve</SectionTitle>
        {priceApprovals.length === 0 ? <EmptyState title="No prices waiting." /> : priceApprovals.map(card)}
      </section>

      <section className="grid gap-3">
        <SectionTitle>Recent projects</SectionTitle>
        <ul className="divide-y rounded-xl border bg-card shadow-xs">
          {projects.slice(0, 8).map((project) => (
            <li key={project.id} className="flex min-h-11 items-center justify-between gap-2 px-4 py-2">
              <Link href={`/projects/${project.id}`} className="font-medium hover:text-primary hover:underline">{project.name}</Link>
              <StatusBadge {...PROJECT_STATUS[project.status]} />
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
