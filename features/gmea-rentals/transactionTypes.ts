import type { RentalIncomeRecord } from "@/features/gmea-rentals/incomeTypes";
import type { RentalExpense } from "@/features/gmea-rentals/types";
import type { RentalIncomeRow } from "@/features/gmea-rentals/utils/rentalWorkbookRecords";

export type RentalTransactionType = "all" | "income" | "expense";
export type RentalTransaction =
  | (RentalIncomeRow & { type: "income"; id: string; date: string })
  | { type: "expense"; id: string; date: string; expense: RentalExpense; rental: RentalIncomeRecord | null };
