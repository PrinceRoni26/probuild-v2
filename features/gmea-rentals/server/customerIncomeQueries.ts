import "server-only";
import { requireGmeaRentalsAccess } from "@/features/gmea-rentals/server/gmeaRentalsQueries";
import { gmeaRentalsReader } from "@/features/gmea-rentals/server/gmeaRentalsDatabase";
import { readAllRentalRows } from "@/features/gmea-rentals/server/readAllRentalRows";
import { mapCustomerIncomeEntry } from "@/features/gmea-rentals/utils/customerIncomeMappers";

export async function getCustomerRentalIncome() {
  await requireGmeaRentalsAccess();
  const db = await gmeaRentalsReader();
  const rows = await readAllRentalRows(async (from, to) => {
    const result = await db.from("gmea_rental_customer_income").select("*").order("created_at").order("id").range(from, to);
    // Keep existing workbook data readable while the additive migration is deployed.
    if (result.error && ["42P01", "PGRST205"].includes(result.error.code)) return { data: [], error: null };
    return result;
  }, "customer rental income");
  return rows.map(mapCustomerIncomeEntry);
}
