import type { RentalIncomeRecord } from "@/features/gmea-rentals/incomeTypes";
import type { RentalExpense } from "@/features/gmea-rentals/types";
import type { RentalTransaction, RentalTransactionType } from "@/features/gmea-rentals/transactionTypes";
import { buildRentalIncomeRows, type RentalIncomeTab } from "@/features/gmea-rentals/utils/rentalWorkbookRecords";
import { rentalClientKey } from "@/features/gmea-rentals/utils/rentalIncomeSelectors";
import { rentalExpenseReportingMonth, rentalExpenseWeekMetadata } from "@/features/gmea-rentals/utils/rentalReportingWeeks";

export function buildRentalTransactions(records: RentalIncomeRecord[], expenses: RentalExpense[]): RentalTransaction[] {
  const rentals = new Map(records.map(row => [row.id, row]));
  return [
    ...buildRentalIncomeRows(records).map(row => ({ ...row, type: "income" as const, id: `income:${row.rental.id}:${row.payment?.id || "none"}`, date: row.payment?.payment_date || "" })),
    ...expenses.map(expense => ({ type: "expense" as const, id: `expense:${expense.id}`, date: expense.date, expense,
      rental: rentals.get(expense.rental_id || expense.income_record_id || "") || null })),
  ];
}

export function selectRentalTransactions(rows: RentalTransaction[], type: RentalTransactionType, paymentType: RentalIncomeTab, query: string, client: string, location: string, month = "") {
  const search = rentalClientKey(query);
  return rows.filter(row => {
    if (type !== "all" && row.type !== type) return false;
    const reportingMonth = row.type === "expense" ? rentalExpenseReportingMonth(row.expense) : row.date.slice(0, 7);
    if (month === "undated" ? Boolean(row.date) : month && reportingMonth !== month) return false;
    if (client && rentalClientKey(row.rental?.client || "") !== client || location && rentalClientKey(row.rental?.location || "") !== location) return false;
    if (paymentType !== "all") {
      if (row.type !== "income") return false;
      if (paymentType === "other" ? row.payment && ["down_payment", "full_payment"].includes(row.payment.payment_type || "unclassified") : row.payment?.payment_type !== paymentType) return false;
    }
    const values = [row.rental?.client || "", row.rental?.location || "", row.rental?.rental_number || "",
      ...(row.rental?.items.map(item => item.equipment_name) || [])];
    if (row.type === "income") values.push(row.payment?.method || "");
    else values.push(row.expense.description, row.expense.supplier, row.expense.method, row.expense.invoice_number, rentalExpenseWeekMetadata(row.expense.notes)?.party || "");
    return values.some(value => rentalClientKey(value).includes(search));
  }).sort((left, right) => {
    if (!left.date || !right.date) return Number(!left.date) - Number(!right.date) || left.id.localeCompare(right.id);
    return left.date.localeCompare(right.date) || left.id.localeCompare(right.id);
  });
}

export function rentalTransactionMonths(rows: RentalTransaction[]) {
  const formatter = new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric", timeZone: "UTC" });
  const months = [...new Set(rows.filter(row => row.date).map(row => row.type === "expense" ? rentalExpenseReportingMonth(row.expense) : row.date.slice(0, 7)))].sort()
    .map(value => ({ value, label: formatter.format(new Date(`${value}-01T00:00:00Z`)) }));
  if (rows.some(row => !row.date)) months.push({ value: "undated", label: "Undated records" });
  return months;
}

export function rentalTransactionOptions(records: RentalIncomeRecord[], key: "client" | "location") {
  return [...new Map(records.filter(row => row[key].trim()).map(row => [rentalClientKey(row[key]), row[key].trim()])).entries()]
    .sort((left, right) => left[1].localeCompare(right[1]));
}
