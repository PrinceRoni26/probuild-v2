import { redirect } from "next/navigation";
import { APP_ROLES, requireRole } from "@/features/gmea-legacy/server/auth";
export default async function NewRentalPage() {
  await requireRole(APP_ROLES.GMEA);
  redirect("/gmea-rentals/bookings");
}
