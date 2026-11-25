import { redirect } from "next/navigation";
import { APP_ROLES, requireRole } from "@/features/gmea-legacy/server/auth";

export default async function GmeaRentalsDashboardRoute() {
  await requireRole([APP_ROLES.GMEA, APP_ROLES.CEO]);
  redirect("/gmea-rentals");
}
