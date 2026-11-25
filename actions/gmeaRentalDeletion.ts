"use server";

import { revalidatePath } from "next/cache";
import { gmeaRentalsWriter } from "@/features/gmea-rentals/server/gmeaRentalsDatabase";
import { requireGmeaRentalsAccess } from "@/features/gmea-rentals/server/gmeaRentalsQueries";
import { validEquipmentId } from "@/features/gmea-rentals/utils/equipmentValidation";

export async function deleteGmeaRentalRecordAction(kind: "rental" | "equipment", id: string, version: number) {
  await requireGmeaRentalsAccess(true);
  if (kind !== "rental" && kind !== "equipment") throw new Error("Invalid record type.");
  validEquipmentId(id);
  if (!Number.isInteger(version) || version < 1) throw new Error("Reload this record before deleting.");
  // The RPC deletes only when the version still matches, so a newer edit cannot be removed.
  const { error } = await (await gmeaRentalsWriter()).rpc("gmea_delete_rental_record", { p_kind: kind, p_id: id, p_version: version });
  if (error) {
    if (error.code === "23503" || error.code === "40001") throw new Error(error.message);
    throw new Error("Unable to delete this record. " + error.message);
  }
  for (const path of ["/gmea-rentals/income", "/gmea-rentals/expenses", "/gmea-rentals/bookings", "/gmea-rentals/equipment", "/gmea-rentals", "/gmea-overview", "/gmea-dashboard", "/gmea-rentals/dashboard", "/gmea-rentals/reports"]) revalidatePath(path);
  if (kind === "rental") revalidatePath(`/gmea-rentals/${id}`);
  return id;
}
