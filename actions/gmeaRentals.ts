"use server";
import { revalidatePath } from "next/cache";
import { rememberGmeaInputOptions } from "@/features/gmea-inputs/server/rememberGmeaInputOptions";
import { APP_ROLES, requireRole } from "@/features/gmea-legacy/server/auth";
import type { Json } from "@/types/database";
import { gmeaRentalsWriter } from "@/features/gmea-rentals/server/gmeaRentalsDatabase";
import {
  getGmeaRentalEquipment,
  getGmeaRentalAnalytics,
  getGmeaRentalOperations,
  getGmeaRentals,
  requireGmeaRentalsAccess,
} from "@/features/gmea-rentals/server/gmeaRentalsQueries";
import {
  normalizeEquipmentMutation,
  validEquipmentId,
} from "@/features/gmea-rentals/utils/equipmentValidation";
import type {
  EquipmentMutation,
  RentalCollectionMutation,
  RentalAssignmentMutation,
  RentalExpenseMutation,
  RentalMutation,
  RentalWorkerMutation,
} from "@/features/gmea-rentals/types";
import { rentalSections } from "@/features/gmea-rentals/utils/rentalSections";
import { normalizeRentalMutation } from "@/features/gmea-rentals/utils/rentalValidation";
import { normalizeRentalCollectionMutation } from "@/features/gmea-rentals/utils/collectionValidation";
import {
  normalizeRentalAssignmentMutation,
  normalizeRentalExpenseMutation,
  normalizeRentalWorkerMutation,
} from "@/features/gmea-rentals/utils/operationsValidation";

export async function getGmeaRentalEquipmentAction() {
  return getGmeaRentalEquipment();
}
export async function getGmeaRentalsAction() {
  return getGmeaRentals();
}
export async function getGmeaRentalAction(id: string) {
  validEquipmentId(id);
  return (await getGmeaRentals(id))[0] ?? null;
}
export async function getGmeaRentalOperationsAction() {
  return getGmeaRentalOperations();
}
export async function getGmeaRentalAnalyticsAction() {
  return getGmeaRentalAnalytics();
}

export async function getUnreadGmeaRentalExpenseCountAction() {
  const { user } = await requireRole(APP_ROLES.CEO);
  const result = await (await gmeaRentalsWriter())
    .from("gmea_rental_expense_notifications")
    .select("id", { count: "exact", head: true })
    .eq("recipient_id", user.id).is("read_at", null);
  if (result.error) throw new Error(result.error.message);
  return result.count || 0;
}

export async function markGmeaRentalExpenseViewedAction(expenseId: string) {
  validEquipmentId(expenseId);
  await requireRole(APP_ROLES.CEO);
  const { error } = await (await gmeaRentalsWriter()).rpc(
    "gmea_mark_rental_expense_viewed",
    { p_expense: expenseId },
  );
  if (error) throw new Error(error.message);
  revalidatePath("/gmea-rentals");
  for (const section of Object.keys(rentalSections)) revalidatePath(`/gmea-rentals/${section}`);
  revalidatePath("/gmea-overview");
  revalidatePath("/gmea-dashboard");
  revalidatePath("/gmea-rentals/dashboard");
  revalidatePath("/gmea-rentals/reports");
}

export async function saveGmeaRentalEquipmentAction(
  id: string | null,
  version: number | null,
  input: EquipmentMutation,
) {
  await requireGmeaRentalsAccess(true);
  const command = normalizeEquipmentMutation(input);
  if (id) {
    validEquipmentId(id);
    if (!Number.isInteger(version) || (version ?? 0) < 1)
      throw new Error("Reload this equipment before saving.");
  } else if (command.kind !== "create")
    throw new Error("Create equipment first.");
  const { data, error } = await (await gmeaRentalsWriter()).rpc(
    "gmea_mutate_rental_equipment",
    {
      p_equipment: id,
      p_version: version,
      p_command: command as unknown as Json,
    },
  );
  if (error) throw new Error(error.message);
  revalidatePath("/gmea-rentals");
  for (const section of Object.keys(rentalSections)) revalidatePath(`/gmea-rentals/${section}`);
  revalidatePath("/gmea-overview");
  revalidatePath("/gmea-dashboard");
  revalidatePath("/gmea-rentals/dashboard");
  revalidatePath("/gmea-rentals/reports");
  return data as string;
}

export async function createGmeaRentalAction(input: RentalMutation) {
  await requireGmeaRentalsAccess(true);
  const command = normalizeRentalMutation(input);
  const { data, error } = await (await gmeaRentalsWriter()).rpc("gmea_mutate_rental", {
    p_rental: null,
    p_version: null,
    p_command: command as unknown as Json,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/gmea-rentals");
  for (const section of Object.keys(rentalSections)) revalidatePath(`/gmea-rentals/${section}`);
  revalidatePath("/gmea-overview");
  revalidatePath("/gmea-dashboard");
  revalidatePath("/gmea-rentals/dashboard");
  revalidatePath("/gmea-rentals/reports");
  revalidatePath("/gmea-rentals/" + data);
  return data;
}

export async function saveGmeaRentalCollectionAction(
  rentalId: string,
  version: number,
  input: RentalCollectionMutation,
) {
  await requireGmeaRentalsAccess(true);
  validEquipmentId(rentalId);
  if (!Number.isInteger(version) || version < 1) {
    throw new Error("Reload this rental before saving.");
  }
  const command = normalizeRentalCollectionMutation(input);
  if (command.kind === "record_payment" && command.value.payment_type !== "unclassified") {
    const schema = await (await gmeaRentalsWriter()).from("gmea_rental_payments").select("payment_type").limit(1);
    if (schema.error) {
      if (["42703", "PGRST204"].includes(schema.error.code)) {
        throw new Error("Payment types are not available yet. Please ask an administrator to finish setting up rental income.");
      }
      throw new Error(schema.error.message);
    }
  }
  if (command.kind === "record_payment") await rememberGmeaInputOptions({ method: command.value.method });
  const { data, error } = await (await gmeaRentalsWriter()).rpc(
    "gmea_mutate_rental_collection",
    {
      p_rental: rentalId,
      p_version: version,
      p_command: command as unknown as Json,
    },
  );
  if (error) throw new Error(error.message);
  revalidatePath("/gmea-rentals");
  for (const section of Object.keys(rentalSections)) revalidatePath(`/gmea-rentals/${section}`);
  revalidatePath("/gmea-overview");
  revalidatePath("/gmea-dashboard");
  revalidatePath("/gmea-rentals/dashboard");
  revalidatePath("/gmea-rentals/reports");
  revalidatePath("/gmea-rentals/" + rentalId);
  return data;
}

export async function saveGmeaRentalWorkerAction(
  workerId: string | null,
  version: number | null,
  input: RentalWorkerMutation,
) {
  await requireGmeaRentalsAccess(true);
  const command = normalizeRentalWorkerMutation(input);
  if (workerId) {
    validEquipmentId(workerId);
    if (!Number.isInteger(version) || (version ?? 0) < 1) {
      throw new Error("Reload this worker before saving.");
    }
  } else if (command.kind !== "create") {
    throw new Error("Create a worker first.");
  }
  const { data, error } = await (await gmeaRentalsWriter()).rpc(
    "gmea_mutate_rental_worker",
    {
      p_worker: workerId,
      p_version: version,
      p_command: command as unknown as Json,
    },
  );
  if (error) throw new Error(error.message);
  revalidatePath("/gmea-rentals");
  for (const section of Object.keys(rentalSections)) revalidatePath(`/gmea-rentals/${section}`);
  revalidatePath("/gmea-overview");
  revalidatePath("/gmea-dashboard");
  revalidatePath("/gmea-rentals/dashboard");
  revalidatePath("/gmea-rentals/reports");
  return data;
}

export async function saveGmeaRentalAssignmentAction(
  rentalId: string,
  version: number,
  input: RentalAssignmentMutation,
) {
  await requireGmeaRentalsAccess(true);
  validEquipmentId(rentalId);
  if (!Number.isInteger(version) || version < 1) {
    throw new Error("Reload this rental before saving.");
  }
  const command = normalizeRentalAssignmentMutation(input);
  const { data, error } = await (await gmeaRentalsWriter()).rpc(
    "gmea_mutate_rental_assignment",
    {
      p_rental: rentalId,
      p_version: version,
      p_command: command as unknown as Json,
    },
  );
  if (error) throw new Error(error.message);
  revalidatePath("/gmea-rentals");
  for (const section of Object.keys(rentalSections)) revalidatePath(`/gmea-rentals/${section}`);
  revalidatePath("/gmea-overview");
  revalidatePath("/gmea-dashboard");
  revalidatePath("/gmea-rentals/dashboard");
  revalidatePath("/gmea-rentals/reports");
  revalidatePath("/gmea-rentals/" + rentalId);
  return data;
}

export async function saveGmeaRentalExpenseAction(
  expenseId: string | null,
  version: number | null,
  input: RentalExpenseMutation,
) {
  await requireGmeaRentalsAccess(true);
  const command = normalizeRentalExpenseMutation(input);
  if (expenseId) {
    validEquipmentId(expenseId);
    if (!Number.isInteger(version) || (version ?? 0) < 1) {
      throw new Error("Reload this expense before saving.");
    }
  } else if (command.kind !== "create") {
    throw new Error("Create an expense first.");
  }
  if (command.kind !== "delete") await rememberGmeaInputOptions({ supplier: command.value.supplier, method: command.value.method });
  const { data, error } = await (await gmeaRentalsWriter()).rpc(
    "gmea_mutate_rental_expense",
    {
      p_expense: expenseId,
      p_version: version,
      p_command: command as unknown as Json,
    },
  );
  if (error) throw new Error(error.message);
  revalidatePath("/gmea-rentals");
  for (const section of Object.keys(rentalSections)) revalidatePath(`/gmea-rentals/${section}`);
  revalidatePath("/gmea-overview");
  revalidatePath("/gmea-dashboard");
  revalidatePath("/gmea-rentals/dashboard");
  revalidatePath("/gmea-rentals/reports");
  return data;
}
