import { requireRole } from "@/lib/auth/session";
import { manilaToday } from "@/lib/dates";
import { PageHeader } from "@/components/app/PageHeader";
import { getPeople, personName } from "@/features/projects/server/getProjects";
import { daysAgo, getPurchaseRequests } from "@/features/purchasing/server/getPurchaseQueues";
import { requesterLabel } from "@/features/purchasing/utils/purchaseStatus";
import { boardSummary, buildBoardItem, pipelineStats, sortBoard } from "@/features/purchasing/utils/purchaserBoard";
import { MobileSummary } from "@/features/purchasing/components/PurchaserSummary";
import { PurchaserBoard } from "@/features/purchasing/components/PurchaserBoard";

export default async function PurchasingPage() {
  const session = await requireRole("purchaser");
  const [{ requests, projects }, people] = await Promise.all([
    // Open work always; finished requests from the last 90 days for the Done tab (D-053).
    getPurchaseRequests({ purchaserId: session.userId, finishedSince: daysAgo(90) }),
    getPeople(),
  ]);
  const today = manilaToday();
  const items = sortBoard(
    requests
      .filter((request) => !["submitted", "returned"].includes(request.status))
      .map((request) => {
        const project = projects.get(request.project_id);
        return buildBoardItem(request, {
          projectName: project?.name ?? "Project",
          projectStatus: project?.status ?? "active",
          requestedByName: requesterLabel(request, (id) => personName(people, id)),
          today,
        });
      }),
  );

  return (
    <>
      <PageHeader title="Purchasing" description="Every approved request, once. Each one shows the one thing that happens next." />
      <MobileSummary {...boardSummary(items)} />
      <PurchaserBoard items={items} stats={pipelineStats(items)} userId={session.userId} />
    </>
  );
}
