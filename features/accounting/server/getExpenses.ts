import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ExpenseWithAllocations } from "@/types/app";

export const EXPENSE_WITH_ALLOCATIONS = "*, allocations:expense_allocations(*)";

function normalize(rows: unknown): ExpenseWithAllocations[] {
  return ((rows ?? []) as ExpenseWithAllocations[]).map((row) => ({ ...row, allocations: row.allocations ?? [] }));
}

/** Expenses, read through RLS (CEO and Accounting only; others get none). */
export async function getExpenses(filter: {
  projectId?: string;
  overhead?: boolean;
  statuses?: ExpenseWithAllocations["status"][];
  /** Only these projects (D-053: pass the live ones instead of reading all history). */
  projectIds?: string[];
  /** Open expenses (submitted / returned) always, others only from this date (YYYY-MM-DD). */
  settledSince?: string;
  /** Expense date range (YYYY-MM-DD): from inclusive, before exclusive. */
  dateFrom?: string;
  dateBefore?: string;
} = {}) {
  if (filter.projectIds && filter.projectIds.length === 0) return [];
  const supabase = await createClient();
  let query = supabase.from("expenses").select(EXPENSE_WITH_ALLOCATIONS).order("expense_date", { ascending: false });
  if (filter.projectId) query = query.eq("project_id", filter.projectId);
  if (filter.overhead) query = query.is("project_id", null);
  if (filter.statuses) query = query.in("status", filter.statuses);
  if (filter.projectIds) query = query.in("project_id", filter.projectIds);
  if (filter.dateFrom) query = query.gte("expense_date", filter.dateFrom);
  if (filter.dateBefore) query = query.lt("expense_date", filter.dateBefore);
  if (filter.settledSince) query = query.or(`status.in.(submitted,returned),expense_date.gte.${filter.settledSince}`);
  const { data, error } = await query;
  if (error) throw new Error(`Failed to load expenses. ${error.message}`);
  return normalize(data);
}

/** Months (YYYY-MM) that have overhead entries, for the month picker. Dates only, no rows. */
export async function getOverheadMonths(): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("expenses").select("expense_date").is("project_id", null)
    .order("expense_date", { ascending: false }).limit(5000);
  return [...new Set((data ?? []).map((row) => row.expense_date.slice(0, 7)))];
}
