import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ProjectStatus, PurchaseRequestStatus, RequestWithOrders } from "@/types/app";

export type ProjectRef = { id: string; name: string; status: ProjectStatus };

/** Orders with deliveries, PO files and payments. RLS returns no PO files or payments to engineers. */
export const REQUEST_WITH_ORDERS =
  "*, orders:purchase_orders(*, deliveries:purchase_deliveries(*), pos:purchase_order_pos(*), payments:purchase_payments(*))";

/** Sorts nested orders and deliveries oldest first. */
export function normalizeRequests(rows: RequestWithOrders[]): RequestWithOrders[] {
  return rows.map((request) => ({
    ...request,
    orders: [...(request.orders ?? [])]
      .sort((a, b) => a.order_no - b.order_no)
      .map((order) => ({
        ...order,
        deliveries: [...(order.deliveries ?? [])].sort((a, b) => (a.created_at < b.created_at ? -1 : 1)),
        pos: [...(order.pos ?? [])].sort((a, b) => (a.created_at < b.created_at ? -1 : 1)),
        payments: [...(order.payments ?? [])].sort((a, b) => (a.created_at < b.created_at ? -1 : 1)),
      })),
  }));
}

/** Purchase requests with orders and deliveries (RLS-filtered), plus their projects. */
export async function getPurchaseRequests(filter: {
  purchaserId?: string;
  statuses?: PurchaseRequestStatus[];
  withPendingOrders?: boolean;
} = {}) {
  const supabase = await createClient();
  let query = supabase.from("purchase_requests").select(REQUEST_WITH_ORDERS).order("created_at", { ascending: false });
  if (filter.purchaserId) query = query.eq("purchaser_id", filter.purchaserId);
  if (filter.statuses) query = query.in("status", filter.statuses);
  const [{ data: requests, error }, { data: projects }] = await Promise.all([
    query,
    supabase.from("projects").select("id, name, status"),
  ]);
  if (error) throw new Error(`Failed to load purchases. ${error.message}`);
  return {
    requests: normalizeRequests((requests ?? []) as RequestWithOrders[]),
    projects: new Map<string, ProjectRef>((projects ?? []).map((project) => [project.id, project])),
  };
}
