import "server-only";
import { getGmeaProjects } from "@/features/gmea-projects/server/gmeaQueries";
import { getGmeaRentalAnalytics } from "@/features/gmea-rentals/server/gmeaRentalsQueries";
import { APP_ROLES, requireRole } from "@/features/gmea-legacy/server/auth";
import type { GmeaOverviewData } from "@/features/gmea-overview/types";

export async function getGmeaOverviewData(): Promise<GmeaOverviewData> {
  await requireRole([APP_ROLES.GMEA, APP_ROLES.CEO]);
  const [projects, rentals] = await Promise.all([
    getGmeaProjects(),
    getGmeaRentalAnalytics(),
  ]);
  return { projects, rentals };
}
