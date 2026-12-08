import { isEngineerRole } from "@/lib/auth/routeAccess";
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Session } from "@/lib/auth/session";

/** Number of items waiting for this user's action, keyed by sidebar href. */
export async function getNavBadges(session: Session): Promise<Record<string, number>> {
  const supabase = await createClient();
  const count = async (query: PromiseLike<{ count: number | null }>) => (await query).count ?? 0;

  if (session.profile.role === "ceo") {
    // GMEA tables are not in the generated types yet (they are typed inside features/gmea-*).
    const untyped = supabase as unknown as SupabaseClient;
    // No count on Dashboard (owner, D-107); the decision list on the page carries it.
    // Unread new GMEA rental expenses, as the old CEO sidebar showed on Rentals.
    const gmeaRentalExpenses = await count(untyped.from("gmea_rental_expense_notifications").select("id", { count: "exact", head: true })
      .eq("recipient_id", session.userId).is("read_at", null));
    return { "/gmea-rentals": gmeaRentalExpenses };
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

  // Purchaser: no sidebar count on Purchasing (owner, D-103); the step cards on the page carry the counts.

  // Accounting: no sidebar count on Things to Do (owner, D-100); the tabs on the page carry the counts.

  return {};
}
