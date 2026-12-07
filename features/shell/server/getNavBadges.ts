import { isEngineerRole } from "@/lib/auth/routeAccess";
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Session } from "@/lib/auth/session";
import { getPurchaseRequests } from "@/features/purchasing/server/getPurchaseQueues";
import { requestQuantities } from "@/features/purchasing/utils/purchaseStatus";
import { getThingsToDo } from "@/features/accounting/server/getAccounting";
import { thingsToDo } from "@/features/accounting/utils/thingsToDo";

/** Number of items waiting for this user's action, keyed by sidebar href. */
export async function getNavBadges(session: Session): Promise<Record<string, number>> {
  const supabase = await createClient();
  const count = async (query: PromiseLike<{ count: number | null }>) => (await query).count ?? 0;

  if (session.profile.role === "ceo") {
    // GMEA tables are not in the generated types yet (they are typed inside features/gmea-*).
    const untyped = supabase as unknown as SupabaseClient;
    const [estimates, requests, prices, expenses, gmeaRentalExpenses] = await Promise.all([
      count(supabase.from("estimates").select("id", { count: "exact", head: true }).eq("status", "submitted")),
      count(supabase.from("purchase_requests").select("id", { count: "exact", head: true }).eq("status", "submitted")),
      count(supabase.from("purchase_orders").select("id", { count: "exact", head: true }).eq("status", "price_pending")),
      count(supabase.from("expenses").select("id", { count: "exact", head: true }).eq("status", "submitted")),
      // Unread new GMEA rental expenses, as the old CEO sidebar showed on Rentals.
      count(untyped.from("gmea_rental_expense_notifications").select("id", { count: "exact", head: true })
        .eq("recipient_id", session.userId).is("read_at", null)),
    ]);
    return { "/dashboard": estimates + requests + prices + expenses, "/gmea-rentals": gmeaRentalExpenses };
  }

  if (isEngineerRole(session.profile.role)) {
    const { data: siteProjects } = await supabase.from("projects").select("id").eq("site_engineer_id", session.userId);
    const siteIds = (siteProjects ?? []).map((project) => project.id);
    const [returnedEstimates, returnedRequests, awaitingDelivery] = await Promise.all([
      count(supabase.from("estimates").select("id", { count: "exact", head: true }).eq("status", "returned").eq("created_by", session.userId)),
      count(supabase.from("purchase_requests").select("id", { count: "exact", head: true }).eq("status", "returned").eq("requested_by", session.userId)),
      siteIds.length
        ? count(supabase.from("purchase_orders").select("id", { count: "exact", head: true })
          .eq("status", "issued").eq("closed_short", false).in("project_id", siteIds))
        : Promise.resolve(0),
    ]);
    return { "/projects": returnedEstimates + returnedRequests + awaitingDelivery };
  }

  if (session.profile.role === "purchaser") {
    const { requests } = await getPurchaseRequests({ purchaserId: session.userId, statuses: ["approved"] });
    const actionable = requests.filter(
      (request) =>
        requestQuantities(request).balance > 0 ||
        request.orders.some((order) => order.status === "price_returned" || order.status === "approved"),
    ).length;
    return { "/purchasing": actionable };
  }

  if (session.profile.role === "accounting") {
    // Things to do (D-048): returned expenses, supplier payments overdue or due in 7 days,
    // and projects missing last period's labor.
    return { "/accounting": thingsToDo(await getThingsToDo()).attention };
  }

  return {};
}
