import { requireRole } from "@/lib/auth/session";
import { EmptyState, PageHeader, SectionTitle } from "@/components/app/PageHeader";
import { AttentionCount } from "@/components/app/StatusBadge";
import { getPeople } from "@/features/projects/server/getProjects";
import { getPurchaseRequests } from "@/features/purchasing/server/getPurchaseQueues";
import { PURCHASER_QUEUES } from "@/features/purchasing/utils/purchaseStatus";
import { RequestCard } from "@/features/purchasing/components/RequestCard";

export default async function PurchasingPage() {
  const session = await requireRole("purchaser");
  const [{ requests, projects }, people] = await Promise.all([
    getPurchaseRequests({ purchaserId: session.userId }),
    getPeople(),
  ]);
  const visible = requests.filter((request) => !["submitted", "returned"].includes(request.status));

  return (
    <>
      <PageHeader title="Purchasing" description="Requests the CEO approved for you, grouped by what to do next." />
      {visible.length === 0 ? <EmptyState title="Nothing assigned to you yet." /> : null}
      {PURCHASER_QUEUES.map((queue) => {
        const items = visible.filter(queue.match);
        if (items.length === 0) return null;
        return (
          <section key={queue.title} className="grid gap-3">
            <SectionTitle aside={queue.needsAction ? <AttentionCount count={items.length} /> : <span className="text-sm text-muted-foreground">({items.length})</span>}>{queue.title}</SectionTitle>
            {items.map((request) => {
              const project = projects.get(request.project_id);
              return (
                <RequestCard
                  key={`${queue.title}-${request.id}`}
                  request={request}
                  people={people}
                  projectName={project?.name ?? "Project"}
                  viewer={{ role: session.profile.role, userId: session.userId, isSiteEngineer: false, projectStatus: project?.status ?? "active" }}
                />
              );
            })}
          </section>
        );
      })}
    </>
  );
}
