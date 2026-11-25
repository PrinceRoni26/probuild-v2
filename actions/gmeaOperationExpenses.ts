"use server";

import { revalidatePath } from "next/cache";
import { APP_ROLES, requireRole } from "@/features/gmea-legacy/server/auth";
import { getGmeaOperationExpenses } from "@/features/gmea-operation-expenses/server/operationExpensesQueries";
import { operationExpensesWriter } from "@/features/gmea-operation-expenses/server/operationExpensesDatabase";
import { normalizeOperationExpenseInput } from "@/features/gmea-operation-expenses/utils/operationExpenseValidation";
import { rememberGmeaInputOptions } from "@/features/gmea-inputs/server/rememberGmeaInputOptions";
import type { OperationExpense } from "@/features/gmea-operation-expenses/types";
import { validEquipmentId } from "@/features/gmea-rentals/utils/equipmentValidation";

export async function getGmeaOperationExpensesAction() { return getGmeaOperationExpenses(); }

export async function deleteGmeaOperationExpenseAction(id: string, version: number) {
  await requireRole(APP_ROLES.GMEA);
  validEquipmentId(id);
  if (!Number.isInteger(version) || version < 1) throw new Error("Reload this expense before deleting.");
  const { error } = await (await operationExpensesWriter()).rpc("gmea_delete_operation_expense", { p_id: id, p_version: version });
  if (error) throw new Error(error.message);
  revalidatePath("/gmea-operation-expenses"); revalidatePath("/gmea-dashboard");
  return id;
}

export async function saveGmeaOperationExpenseAction(version: number | null, input: unknown) {
  await requireRole(APP_ROLES.GMEA);
  const value = normalizeOperationExpenseInput(input);
  if (version !== null && (!Number.isInteger(version) || version < 1)) throw new Error("Reload this expense before saving.");
  await rememberGmeaInputOptions({ supplier: value.payee, method: value.method });
  // Create (version null) or update in one RPC; a retried create returns the saved row.
  const { data, error } = await (await operationExpensesWriter()).rpc("gmea_save_operation_expense", { p_version: version, p_value: value });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("This operation expense changed. Reload before saving.");
  revalidatePath("/gmea-operation-expenses");
  revalidatePath("/gmea-dashboard");
  const saved = data as unknown as OperationExpense & { alreadyAdded: boolean };
  return { ...saved, amount: Number(saved.amount) };
}
