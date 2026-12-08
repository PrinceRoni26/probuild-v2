import { APP_ROLES, requireRole } from "@/features/gmea-legacy/server/auth";
import { getGmeaOverviewData } from "@/features/gmea-overview/server/gmeaOverviewQueries";
import GmeaOverviewPage from "@/features/gmea-overview/components/GmeaOverviewPage";

export const metadata = { title: "GMEA Overview" };

/** GMEA Overview: both divisions (Electronics & Solar, Rentals) on one page (D-086). */
export default async function GmeaOverviewRoute() {
  const { profile } = await requireRole([APP_ROLES.GMEA, APP_ROLES.CEO]);
  const data = await getGmeaOverviewData();
  return <GmeaOverviewPage initialData={data} canEdit={profile.role === APP_ROLES.GMEA} />;
}
