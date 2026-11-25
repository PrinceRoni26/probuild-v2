import "server-only";
import { requireGmeaRentalsAccess } from "@/features/gmea-rentals/server/gmeaRentalsQueries";
import { gmeaRentalsReader } from "@/features/gmea-rentals/server/gmeaRentalsDatabase";
import { readAllRentalRows } from "@/features/gmea-rentals/server/readAllRentalRows";
import { mapHistoricalIncomeRecords } from "@/features/gmea-rentals/utils/historicalIncomeMappers";
import { getCustomerRentalIncome } from "@/features/gmea-rentals/server/customerIncomeQueries";

export async function getHistoricalRentalIncome() {
  await requireGmeaRentalsAccess();
  const db = await gmeaRentalsReader();
  const imports = await readAllRentalRows((from,to)=>db.from("gmea_rental_income_imports")
    .select("*").order("imported_at").order("source_hash").range(from,to), "historical rental income");
  const customerIncome = await getCustomerRentalIncome();
  return [...imports.flatMap(row=>mapHistoricalIncomeRecords(row.records,row.imported_at,row.imported_by)), ...customerIncome];
}
