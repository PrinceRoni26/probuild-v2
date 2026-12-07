import "server-only";
import { createClient } from "@/lib/supabase/server";
import { manilaToday } from "@/lib/dates";
import type { BoqItemWithLines, EstimateItemRow, ProjectStatus, RequestWithOrders } from "@/types/app";
import { normalizeRequests, REQUEST_WITH_ORDERS } from "@/features/purchasing/server/getPurchaseQueues";
import { getExpenses } from "@/features/accounting/server/getExpenses";
import { unpaidRows } from "@/features/accounting/utils/unpaid";

/** Reads for Accounting's pages (D-045, D-048). All through RLS as the signed-in user. */

export type WorkDone = { percent: number; date: string };

export type ExpenseProject = {
  id: string;
  name: string;
  status: ProjectStatus;
  /** Approved estimate's BOQ with its lines; empty when the project has no approved estimate. */
  boq: BoqItemWithLines[];
  hasEstimate: boolean;
  workDone: WorkDone | null;
};

const EXPENSE_PROJECT_STATUSES: ProjectStatus[] = ["active", "on_hold", "completed"];

type BoqQueryRow = BoqItemWithLines & { lines: EstimateItemRow[] | null };

function sortBoq(rows: BoqQueryRow[] | null): BoqItemWithLines[] {
  return [...(rows ?? [])]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((item) => ({ ...item, lines: [...(item.lines ?? [])].sort((a, b) => a.sort_order - b.sort_order) }));
}

/** Latest work done (progress %) per project, via the project_work_done RPC (no Progress tab needed). */
export async function getWorkDone(projectIds: string[]) {
  const result = new Map<string, WorkDone>();
  if (projectIds.length === 0) return result;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("project_work_done", { p_project_ids: projectIds });
  if (error) throw new Error(`Failed to load work done. ${error.message}`);
  for (const row of data ?? []) result.set(row.project_id, { percent: Number(row.overall_percent), date: row.progress_date });
  return result;
}

/** Projects Accounting can add expenses to, with their approved estimate lines and work done. */
export async function getExpenseProjects(): Promise<ExpenseProject[]> {
  const supabase = await createClient();
  const { data: projects, error } = await supabase
    .from("projects")
    .select("id, name, status, approved_estimate_id")
    .in("status", EXPENSE_PROJECT_STATUSES)
    .order("name");
  if (error) throw new Error(`Failed to load projects. ${error.message}`);
  const rows = projects ?? [];
  const estimateIds = rows.map((row) => row.approved_estimate_id).filter((value): value is string => Boolean(value));

  const [estimates, workDone] = await Promise.all([
    estimateIds.length
      ? supabase.from("estimates").select("id, boq:estimate_boq_items(*, lines:estimate_items(*))").in("id", estimateIds)
      : Promise.resolve({ data: [], error: null }),
    getWorkDone(rows.map((row) => row.id)),
  ]);
  if (estimates.error) throw new Error(`Failed to load estimates. ${estimates.error.message}`);
  const boqByEstimate = new Map(
    ((estimates.data ?? []) as unknown as { id: string; boq: BoqQueryRow[] | null }[]).map((row) => [row.id, sortBoq(row.boq)]),
  );

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    status: row.status,
    boq: row.approved_estimate_id ? boqByEstimate.get(row.approved_estimate_id) ?? [] : [],
    hasEstimate: Boolean(row.approved_estimate_id),
    workDone: workDone.get(row.id) ?? null,
  }));
}

/** Requests that have an issued (or settled) order, with their orders, POs, payments and deliveries. */
export async function getIssuedPurchases(): Promise<RequestWithOrders[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchase_requests")
    .select(REQUEST_WITH_ORDERS.replace("orders:purchase_orders(", "orders:purchase_orders!inner("))
    // Issued (still owed) always; settled (fully paid) only from the last 90 days (D-053).
    .or(`status.eq.issued,and(status.eq.settled,settled_at.gte.${new Date(Date.now() - 90 * 86_400_000).toISOString()})`, { referencedTable: "orders" })
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Failed to load purchase orders. ${error.message}`);
  return normalizeRequests((data ?? []) as unknown as RequestWithOrders[]);
}

/** Unpaid POs with the project names they belong to. */
export async function getUnpaidPos() {
  const today = manilaToday();
  const [purchases, projects] = await Promise.all([getIssuedPurchases(), getProjectNames()]);
  return { today, rows: unpaidRows(purchases, today), projects };
}

/** Project names by id (plain object, so it can be passed to client components). */
export async function getProjectNames(): Promise<Record<string, string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").select("id, name").order("name");
  if (error) throw new Error(`Failed to load projects. ${error.message}`);
  return Object.fromEntries((data ?? []).map((row) => [row.id, row.name]));
}

/** Things to do: every expense (for labor history), unpaid POs, projects with estimates. */
export async function getThingsToDo() {
  const today = manilaToday();
  const [expenses, purchases, projects, names] = await Promise.all([
    // Open expenses plus a year of history (labor periods, this month's totals), not all of it (D-053).
    getExpenses({ settledSince: new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10) }),
    getIssuedPurchases(), getExpenseProjects(), getProjectNames(),
  ]);
  return { today, expenses, unpaid: unpaidRows(purchases, today), projects, names };
}
