import { requireRole } from "@/lib/auth/session";
import { PageHeader } from "@/components/app/PageHeader";
import { getCeoDashboard } from "@/features/dashboard/server/getCeoDashboard";
import { CeoStats } from "@/features/dashboard/components/CeoStats";
import { DecisionQueue } from "@/features/dashboard/components/DecisionQueue";

export default async function CeoDashboardPage() {
  await requireRole("ceo");
  const { decisions, stats, health } = await getCeoDashboard();

  return (
    <>
      <PageHeader title="Dashboard" description="Decide what is waiting for you. Project health is under Projects." />
      <CeoStats stats={stats} health={health} />
      <DecisionQueue items={decisions} />
    </>
  );
}
