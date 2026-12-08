import { notFound, redirect } from "next/navigation";
import { APP_ROLES, requireRole } from "@/features/gmea-legacy/server/auth";
import { isProjectMetric } from "@/features/gmea-projects/utils/projectMetrics";
import { isGmeaOverviewMetric } from "@/features/gmea-overview/utils/gmeaOverviewMetrics";
import { getGmeaOverviewData } from "@/features/gmea-overview/server/gmeaOverviewQueries";
import GmeaOverviewDetailsPage from "@/features/gmea-overview/components/GmeaOverviewDetailsPage";

/** One overview metric across both divisions (D-086). Old project-metric links still forward. */
export default async function GmeaOverviewMetricRoute({ params }: { params: Promise<{ metric: string }> }) {
  const { profile } = await requireRole([APP_ROLES.GMEA, APP_ROLES.CEO]);
  const { metric } = await params;
  if (isGmeaOverviewMetric(metric)) {
    const data = await getGmeaOverviewData();
    return <GmeaOverviewDetailsPage initialData={data} metric={metric} canEdit={profile.role === APP_ROLES.GMEA} />;
  }
  if (isProjectMetric(metric)) redirect(`/gmea-projects/summary/${metric}`);
  notFound();
}
