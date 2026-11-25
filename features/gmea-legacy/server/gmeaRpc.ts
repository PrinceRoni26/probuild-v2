import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/features/gmea-legacy/server/supabase";

// Signatures of the gmea_* RPCs (supabase/migrations/20261125000002_gmea_v2_access.sql).
// Every one identifies the actor with auth.uid(); none takes an actor id.
type Fn<Args, Returns> = { Args: Args; Returns: Returns };
type Cmd = { p_version: number | null; p_command: unknown };

export type GmeaRpcFunctions = {
  gmea_mutate_project: Fn<{ p_project: string | null } & Cmd, string>;
  gmea_mark_expense_viewed: Fn<{ p_project: string; p_expense: string }, undefined>;
  gmea_mutate_rental: Fn<{ p_rental: string | null } & Cmd, string>;
  gmea_mutate_rental_assignment: Fn<{ p_rental: string } & Cmd, string>;
  gmea_mutate_rental_collection: Fn<{ p_rental: string } & Cmd, string>;
  gmea_mutate_rental_equipment: Fn<{ p_equipment: string | null } & Cmd, string>;
  gmea_mutate_rental_expense: Fn<{ p_expense: string | null } & Cmd, string>;
  gmea_mutate_rental_worker: Fn<{ p_worker: string | null } & Cmd, string>;
  gmea_mark_rental_expense_viewed: Fn<{ p_expense: string }, undefined>;
  gmea_import_rental_history_record: Fn<{ p_record: unknown }, string>;
  gmea_import_customer_income: Fn<{ p_batch: unknown }, string>;
  gmea_save_customer_income: Fn<{ p_input: unknown }, string>;
  gmea_create_customer_expense: Fn<{ p_record: string; p_command: unknown }, string>;
  gmea_remember_input_options: Fn<{ p_options: { field: string; value: string }[] }, undefined>;
  gmea_save_operation_expense: Fn<{ p_version: number | null; p_value: unknown },
    Record<string, unknown> & { amount: number | string; alreadyAdded: boolean }>;
  gmea_delete_operation_expense: Fn<{ p_id: string; p_version: number }, string>;
  gmea_delete_rental_record: Fn<{ p_kind: "rental" | "equipment"; p_id: string; p_version: number }, string>;
  gmea_update_rental_customer: Fn<{ p_id: string; p_version: number; p_client: string; p_location: string }, string>;
  gmea_edit_customer_income: Fn<{
    p_id: string; p_version: number; p_remove: boolean;
    p_client: string; p_location: string; p_service: string; p_charge: number | null;
  }, string>;
  gmea_replace_income_import_records: Fn<{ p_source_hash: string; p_expected_revision: string | null; p_records: unknown }, string>;
  gmea_mark_rental_expense_notifications_read: Fn<{ p_expense_ids: string[] }, undefined>;
};

type RpcOnly = { public: {
  Tables: Record<string, never>; Views: Record<string, never>; Functions: GmeaRpcFunctions;
  Enums: Record<string, never>; CompositeTypes: Record<string, never>;
} };

/** Session client typed for the gmea_* RPCs. */
export async function gmeaRpcClient() {
  return (await createSupabaseServerClient()) as unknown as SupabaseClient<RpcOnly>;
}
