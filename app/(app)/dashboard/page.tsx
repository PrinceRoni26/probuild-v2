import { requireRole } from "@/lib/auth/session";
import { PageHeader } from "@/components/app/PageHeader";
import { getCeoDashboard } from "@/features/dashboard/server/getCeoDashboard";
import { CeoStats } from "@/features/dashboard/components/CeoStats";
import { DecisionQueue } from "@/features/dashboard/components/DecisionQueue";
import { getRecentDecisions } from "@/features/dashboard/server/getRecentDecisions";

export default async function CeoDashboardPage() {
  const session = await requireRole("ceo");
  const [{ decisions, stats, health }, decided] = await Promise.all([getCeoDashboard(), getRecentDecisions(session.userId)]);

  return (
    // Desktop: the dashboard is exactly one screen tall (screen minus the frame's top and bottom
    // padding). The decision box takes what is left, and its list and detail panel scroll inside (D-088).
    <div className="grid gap-6 xl:h-[calc(100dvh-4rem)] xl:min-h-[640px] xl:grid-rows-[auto_auto_minmax(0,1fr)]">
      <PageHeader title="Dashboard" description="Decide what is waiting for you. Project health is under Projects." />
      <CeoStats stats={stats} health={health} />
      <DecisionQueue items={decisions} decided={decided} />
    </div>
  );
}
