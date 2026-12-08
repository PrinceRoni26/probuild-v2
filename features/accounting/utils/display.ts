import { BUSINESS_TIME_ZONE, formatDate } from "@/lib/dates";
import type { ExpenseCategory, ExpenseWithAllocations } from "@/types/app";
import { CATEGORY_LABELS } from "@/features/accounting/utils/expenses";

/** Display text for Accounting's lists (images 4, 8, 9). Pure. */

/** "11/24" from a date column. */
export const shortDate = (value: string | null | undefined) => (value ? formatDate(value).slice(0, 5) : "—");

/** "11/24 – 11/30" for a period, or null. */
export function shortPeriod(expense: { period_start: string | null; period_end: string | null }) {
  if (!expense.period_start || !expense.period_end) return null;
  return `${shortDate(expense.period_start)} – ${shortDate(expense.period_end)}`;
}

/** Kind tag text, as in the mockups. */
export const KIND_TAG: Record<ExpenseCategory, string> = {
  labor: "Labor",
  subcontractor: "Subcontractor",
  equipment: "Equipment",
  permits_misc: "Permits",
  office_rent: "Rent",
  admin_salaries: "Salaries",
  utilities: "Utilities",
  office_supplies: "Supplies",
  other_overhead: "Other",
};

/** Main line: "Week 11/24 – 11/30" for labor; otherwise what it was for, or the category. */
export function expenseWhat(expense: ExpenseWithAllocations) {
  if (expense.category === "labor") return `Week ${shortPeriod(expense) ?? shortDate(expense.expense_date)}`;
  return expense.description ?? CATEGORY_LABELS[expense.category];
}

/** Second line: workers for labor; "Payee · 11/28 · OR no." for others. */
export function expenseWhen(expense: ExpenseWithAllocations) {
  if (expense.category === "labor") return expense.worker_count ? `${expense.worker_count} workers` : "Workers not recorded";
  return [expense.payee, shortDate(expense.expense_date), expense.reference_no].filter(Boolean).join(" · ");
}

/** "What" column on its own (D-099): the description; labor shows its crew size instead of the week. */
export function expenseWhatOnly(expense: ExpenseWithAllocations) {
  if (expense.category === "labor") return expense.worker_count ? `Labor · ${expense.worker_count} workers` : "Labor";
  return expense.description ?? CATEGORY_LABELS[expense.category];
}

/** "When" / "Period" column (D-099): the period when there is one (labor weeks, monthly bills), else the date. */
export function expenseWhenOnly(expense: ExpenseWithAllocations) {
  return shortPeriod(expense) ?? shortDate(expense.expense_date);
}

/** Status sub-line: "Sent 12/01", "CEO 11/21", the return reason, or the void reason. */
export function statusNote(expense: ExpenseWithAllocations) {
  if (expense.status === "submitted") return `Sent ${shortDate(manilaDate(expense.submitted_at))}`;
  if (expense.status === "approved") return expense.reviewed_at ? `CEO ${shortDate(manilaDate(expense.reviewed_at))}` : "Approved";
  if (expense.status === "returned") return expense.return_reason ?? "Returned";
  return expense.void_reason ?? "Voided";
}

/** A timestamptz as a Manila date (YYYY-MM-DD). */
export function manilaDate(timestamp: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TIME_ZONE }).format(new Date(timestamp));
}

/** "2026-12" for a Manila date or timestamp. */
export const monthKey = (value: string) => (value.length > 10 ? manilaDate(value) : value).slice(0, 7);

/** "December 2026" from "2026-12". */
export function monthLabel(key: string) {
  const [year, month] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(Date.UTC(year, month - 1, 1));
}
