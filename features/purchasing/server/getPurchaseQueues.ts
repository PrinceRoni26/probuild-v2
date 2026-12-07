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

/** Request statuses that are finished; lists keep only recent ones (D-053). */
const FINISHED: PurchaseRequestStatus[] = ["completed", "closed", "cancelled"];

/** ISO date `days` ago, for "finished since" filters. */
export function daysAgo(days: number) {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

/**
 * Purchase requests with orders and deliveries (RLS-filtered), plus their projects.
 * Bounded so pages stay fast as history grows (D-053): `projectIds` limits to those
 * projects (pass the live ones), `finishedSince` drops requests finished before that time.
 */
export async function getPurchaseRequests(filter: {
  purchaserId?: string;
  statuses?: PurchaseRequestStatus[];
  withPendingOrders?: boolean;
  projectIds?: string[];
  finishedSince?: string;
} = {}) {
  const supabase = await createClient();
  if (filter.projectIds && filter.projectIds.length === 0) {
    return { requests: [] as RequestWithOrders[], projects: new Map<string, ProjectRef>() };
  }
  let query = supabase.from("purchase_requests").select(REQUEST_WITH_ORDERS).order("created_at", { ascending: false });
  if (filter.purchaserId) query = query.eq("purchaser_id", filter.purchaserId);
  if (filter.statuses) query = query.in("status", filter.statuses);
  if (filter.projectIds) query = query.in("project_id", filter.projectIds);
  if (filter.finishedSince) query = query.or(`status.not.in.(${FINISHED.join(",")}),updated_at.gte.${filter.finishedSince}`);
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
