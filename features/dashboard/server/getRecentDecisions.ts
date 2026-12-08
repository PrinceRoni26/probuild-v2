import "server-only";
import { ageText } from "@/features/dashboard/utils/decisions";
import { createClient } from "@/lib/supabase/server";
import { toCents } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { CATEGORY_SHORT } from "@/features/accounting/utils/expenses";
import type { DecidedItem } from "@/features/dashboard/utils/recentDecisions";
import type { ExpenseCategory, VatMode } from "@/types/app";
import { estimateMoney } from "@/features/estimates/utils/quotation";

/** Audit actions written by the CEO's approve / return RPCs, and what each one decided. */
const ACTIONS: Record<string, { kind: DecidedItem["kind"]; decision: DecidedItem["decision"] }> = {
  estimate_approved: { kind: "estimate", decision: "approved" },
  estimate_returned: { kind: "estimate", decision: "returned" },
  purchase_request_approved: { kind: "request", decision: "approved" },
  purchase_request_returned: { kind: "request", decision: "returned" },
  purchase_order_approved: { kind: "price", decision: "approved" },
  purchase_order_returned: { kind: "price", decision: "returned" },
  expense_approved: { kind: "expense", decision: "approved" },
  expense_returned: { kind: "expense", decision: "returned" },
};
type OrderBit = { id: string; order_no: number; total_price: number; request_id: string };
type ExpenseBit = { id: string; category: string; period_start: string | null; period_end: string | null; amount: number; description: string | null };
type EstimateBit = Parameters<typeof estimateMoney>[0] & { id: string; project_id: string };
type RequestBit = { id: string; item_name: string; request_no: number; quantity: number; unit: string };
type ProjectBit = { id: string; name: string; vat_mode: VatMode; vat_rate: number };
const none = <T,>() => Promise.resolve({ data: [] as T[] });

const DAYS_SHOWN = 30;
const MAX_SHOWN = 40;

/**
 * What the CEO decided recently, newest first (D-053): from audit_logs, since the last
 * "Clear" and at most 30 days back. Read through RLS with the CEO's own session.
 */
export async function getRecentDecisions(userId: string): Promise<DecidedItem[]> {
  const supabase = await createClient();
  const { data: me } = await supabase.from("profiles").select("decisions_cleared_at").eq("id", userId).single();
  const now = Date.now();
  const floor = new Date(now - DAYS_SHOWN * 86_400_000).toISOString();
  const since = me?.decisions_cleared_at && me.decisions_cleared_at > floor ? me.decisions_cleared_at : floor;

  const { data: logs } = await supabase.from("audit_logs")
    .select("id, action, entity_id, project_id, payload, created_at")
    .eq("actor_id", userId).in("action", Object.keys(ACTIONS)).gt("created_at", since)
    .order("created_at", { ascending: false }).limit(MAX_SHOWN);
  if (!logs?.length) return [];

  const idsOf = (kind: DecidedItem["kind"]) =>
    [...new Set(logs.filter((log) => ACTIONS[log.action].kind === kind && log.entity_id).map((log) => log.entity_id!))];
  const orderIds = idsOf("price");
  const [{ data: orders }, { data: expenses }, { data: estimates }] = await Promise.all([
    orderIds.length ? supabase.from("purchase_orders").select("id, order_no, total_price, request_id").in("id", orderIds) : none<OrderBit>(),
    idsOf("expense").length
      ? supabase.from("expenses").select("id, category, period_start, period_end, amount, description").in("id", idsOf("expense"))
      : none<ExpenseBit>(),
    // Contract price, like the dashboard and the approve dialog (D-082).
    idsOf("estimate").length
      ? supabase.from("estimates").select("*, boq:estimate_boq_items(item_no, scope, quantity, unit, lines:estimate_items(line_total))").in("id", idsOf("estimate"))
      : none<EstimateBit>(),
  ]);
  const requestIds = [...new Set([...idsOf("request"), ...(orders ?? []).map((order) => order.request_id)])];
  const projectIds = [...new Set(logs.map((log) => log.project_id).filter((id): id is string => Boolean(id)))];
  const [{ data: requests }, { data: projects }] = await Promise.all([
    requestIds.length
      ? supabase.from("purchase_requests").select("id, item_name, request_no, quantity, unit").in("id", requestIds)
      : none<RequestBit>(),
    projectIds.length ? supabase.from("projects").select("id, name, vat_mode, vat_rate").in("id", projectIds) : none<ProjectBit>(),
  ]);

  const byId = <T extends { id: string }>(rows: T[] | null) => new Map((rows ?? []).map((row) => [row.id, row]));
  const orderById = byId(orders);
  const expenseById = byId(expenses);
  const estimateById = byId(estimates);
  const requestById = byId(requests);
  const projectName = new Map((projects ?? []).map((project) => [project.id, project.name]));
  const projectById = byId(projects as ProjectBit[] | null);

  return logs.map((log): DecidedItem => {
    const { kind, decision } = ACTIONS[log.action];
    const payload = (log.payload ?? {}) as { reason?: string | null; total?: number; total_price?: number; amount?: number };
    const project = log.project_id ? projectName.get(log.project_id) ?? "Project" : "Operating expenses";
    let title = "";
    let amount: number | null = null;
    let href = log.project_id ? `/projects/${log.project_id}` : "/accounting/overhead";
    if (kind === "estimate") {
      title = `${project} — estimate (contract price)`;
      const estimate = estimateById.get(log.entity_id ?? "") as EstimateBit | undefined;
      const vatOf = log.project_id ? projectById.get(log.project_id) : undefined;
      amount = estimate
        ? estimateMoney(estimate, { mode: vatOf?.vat_mode ?? "exclusive", rate: Number(vatOf?.vat_rate ?? 12) }).contractCents / 100
        : payload.total ?? null;
      href += "?tab=estimate";
    } else if (kind === "request") {
      const request = requestById.get(log.entity_id ?? "");
      title = request ? `${request.item_name} — ${Number(request.quantity)} ${request.unit}` : "Purchase request";
      href += "?tab=purchases";
    } else if (kind === "price") {
      const order = orderById.get(log.entity_id ?? "");
      const request = order ? requestById.get(order.request_id) : undefined;
      title = request ? `${request.item_name} — order #${order!.order_no}` : "Order price";
      amount = payload.total_price ?? order?.total_price ?? null;
      href += "?tab=purchases";
    } else {
      const expense = expenseById.get(log.entity_id ?? "");
      const label = expense ? CATEGORY_SHORT[expense.category as ExpenseCategory] ?? "Expense" : "Expense";
      const period = expense?.period_start ? ` · ${formatDate(expense.period_start)}–${formatDate(expense.period_end)}` : "";
      title = `${label}${period}`;
      amount = payload.amount ?? expense?.amount ?? null;
      if (log.project_id) href += "?tab=expenses";
    }
    return {
      key: String(log.id), kind, decision, title, project, href, at: log.created_at, agoText: ageText(log.created_at, now),
      amountCents: amount === null ? null : toCents(amount),
      reason: payload.reason ?? null,
    };
  });
}
