import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Session } from "@/lib/auth/session";
import { getPurchaseRequests } from "@/features/purchasing/server/getPurchaseQueues";
import { requestQuantities } from "@/features/purchasing/utils/purchaseStatus";

/** Number of items waiting for this user's action, keyed by sidebar href. */
export async function getNavBadges(session: Session): Promise<Record<string, number>> {
  const supabase = await createClient();
  const count = async (query: PromiseLike<{ count: number | null }>) => (await query).count ?? 0;

  if (session.profile.role === "ceo") {
    const [estimates, requests, prices] = await Promise.all([
      count(supabase.from("estimates").select("id", { count: "exact", head: true }).eq("status", "submitted")),
      count(supabase.from("purchase_requests").select("id", { count: "exact", head: true }).eq("status", "submitted")),
      count(supabase.from("purchase_orders").select("id", { count: "exact", head: true }).eq("status", "price_pending")),
    ]);
    return { "/dashboard": estimates + requests + prices };
  }

  if (session.profile.role === "engineer") {
    const { data: siteProjects } = await supabase.from("projects").select("id").eq("site_engineer_id", session.userId);
    const siteIds = (siteProjects ?? []).map((project) => project.id);
    const [returnedEstimates, returnedRequests, awaitingDelivery, fromSite] = await Promise.all([
      count(supabase.from("estimates").select("id", { count: "exact", head: true }).eq("status", "returned").eq("created_by", session.userId)),
      count(supabase.from("purchase_requests").select("id", { count: "exact", head: true }).eq("status", "returned").eq("requested_by", session.userId)),
      siteIds.length
        ? count(supabase.from("purchase_orders").select("id", { count: "exact", head: true }).eq("status", "paid").in("project_id", siteIds))
        : Promise.resolve(0),
      siteIds.length
        ? count(supabase.from("site_requests").select("id", { count: "exact", head: true }).eq("status", "new").in("project_id", siteIds))
        : Promise.resolve(0),
    ]);
    return { "/projects": returnedEstimates + returnedRequests + awaitingDelivery + fromSite };
  }

  if (session.profile.role === "purchaser") {
    const { requests } = await getPurchaseRequests({ purchaserId: session.userId, statuses: ["approved"] });
    const actionable = requests.filter(
      (request) =>
        requestQuantities(request).balance > 0 ||
        request.orders.some((order) => order.status === "price_returned" || order.status === "ready_to_pay"),
    ).length;
    return { "/purchasing": actionable };
  }

  return {};
}
