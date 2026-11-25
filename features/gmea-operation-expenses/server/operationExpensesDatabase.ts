import "server-only";
import type { GmeaRpcFunctions } from "@/features/gmea-legacy/server/gmeaRpc";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  createSupabaseServerClient } from "@/features/gmea-legacy/server/supabase";
import type { OperationExpense } from "@/features/gmea-operation-expenses/types";

type OperationDatabase = { public: {
  Tables: { gmea_operation_expenses: { Row: OperationExpense; Insert: Partial<OperationExpense>; Update: Partial<OperationExpense>; Relationships: [] } };
  Views: Record<string, never>; Functions: GmeaRpcFunctions; Enums: Record<string, never>; CompositeTypes: Record<string, never>;
} };
export async function operationExpensesReader() {
  return await createSupabaseServerClient() as unknown as SupabaseClient<OperationDatabase>;
}
export async function operationExpensesWriter() {
  return (await createSupabaseServerClient()) as unknown as SupabaseClient<OperationDatabase>;
}
