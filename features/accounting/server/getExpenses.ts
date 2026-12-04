import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ExpenseWithAllocations } from "@/types/app";

export const EXPENSE_WITH_ALLOCATIONS = "*, allocations:expense_allocations(*)";

function normalize(rows: unknown): ExpenseWithAllocations[] {
  return ((rows ?? []) as ExpenseWithAllocations[]).map((row) => ({ ...row, allocations: row.allocations ?? [] }));
}

/** Expenses, read through RLS (CEO and Accounting only; others get none). */
export async function getExpenses(filter: { projectId?: string; overhead?: boolean; statuses?: ExpenseWithAllocations["status"][] } = {}) {
  const supabase = await createClient();
  let query = supabase.from("expenses").select(EXPENSE_WITH_ALLOCATIONS).order("expense_date", { ascending: false });
  if (filter.projectId) query = query.eq("project_id", filter.projectId);
  if (filter.overhead) query = query.is("project_id", null);
  if (filter.statuses) query = query.in("status", filter.statuses);
  const { data, error } = await query;
  if (error) throw new Error(`Failed to load expenses. ${error.message}`);
  return normalize(data);
}
