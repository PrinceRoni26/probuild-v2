import type { BadgeTone } from "@/components/app/StatusBadge";
import { formatDate } from "@/lib/dates";
import { toCents, type Cents } from "@/lib/money";
import type { BoqItemWithLines, ExpenseCategory, ExpenseStatus, ExpenseWithAllocations } from "@/types/app";

/** Labels and pure helpers for Accounting's expenses (D-045, D-046). */

export const PROJECT_CATEGORIES = ["labor", "subcontractor", "equipment", "permits_misc"] as const satisfies readonly ExpenseCategory[];
export const OVERHEAD_CATEGORIES = [
  "office_rent", "admin_salaries", "utilities", "office_supplies", "other_overhead",
] as const satisfies readonly ExpenseCategory[];

export const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  labor: "Labor (workers' pay)",
  subcontractor: "Subcontractor payment",
  equipment: "Equipment rental, fuel, hauling",
  permits_misc: "Permits, fees, misc. site costs",
  office_rent: "Office rent",
  admin_salaries: "Admin salaries",
  utilities: "Utilities",
  office_supplies: "Office supplies",
  other_overhead: "Other overhead",
};

export const CATEGORY_SHORT: Record<ExpenseCategory, string> = {
  labor: "Labor",
  subcontractor: "Subcontractor",
  equipment: "Equipment",
  permits_misc: "Permits & misc.",
  office_rent: "Office rent",
  admin_salaries: "Admin salaries",
  utilities: "Utilities",
  office_supplies: "Office supplies",
  other_overhead: "Other",
};

export const EXPENSE_STATUS: Record<ExpenseStatus, { label: string; tone: BadgeTone }> = {
  submitted: { label: "Waiting for CEO", tone: "muted" },
  returned: { label: "Returned — fix it", tone: "danger" },
  approved: { label: "Approved", tone: "success" },
  voided: { label: "Voided", tone: "muted" },
};

export function periodText(expense: { period_start: string | null; period_end: string | null }) {
  if (!expense.period_start || !expense.period_end) return null;
  return `${formatDate(expense.period_start)}–${formatDate(expense.period_end)}`;
}

/** One-line title: "Labor · Week of 11/24/2026–11/30/2026" or "Equipment · Backhoe Rentals". */
export function expenseTitle(expense: ExpenseWithAllocations) {
  const period = periodText(expense);
  const detail = expense.category === "labor" && period ? `Week of ${period}` : expense.description ?? expense.payee ?? period;
  return detail ? `${CATEGORY_SHORT[expense.category]} · ${detail}` : CATEGORY_SHORT[expense.category];
}

export type LineLookup = { lineLabel: (id: string) => string | null; scopeLabel: (id: string) => string | null };

export function lineLookup(boq: BoqItemWithLines[]): LineLookup {
  const lines = new Map(boq.flatMap((item) => item.lines.map((line) => [line.id, `${item.item_no} · ${line.description}`] as const)));
  const scopes = new Map(boq.map((item) => [item.id, `${item.item_no} ${item.scope}`] as const));
  return { lineLabel: (id) => lines.get(id) ?? null, scopeLabel: (id) => scopes.get(id) ?? null };
}

/** Where the expense is tied: estimate line(s), or a whole scope. */
export function allocationText(expense: ExpenseWithAllocations, lookup: LineLookup) {
  if (!expense.project_id) return "Operating expenses";
  return expense.allocations
    .map((allocation) => (allocation.estimate_item_id
      ? lookup.lineLabel(allocation.estimate_item_id) ?? "Estimate line"
      : `Whole scope: ${lookup.scopeLabel(allocation.boq_item_id) ?? "scope"}`))
    .join(", ");
}

export type ExpenseTotals = { approvedCents: Cents; waitingCents: Cents; returnedCents: Cents; byCategory: Map<ExpenseCategory, Cents> };

export function expenseTotals(expenses: ExpenseWithAllocations[]): ExpenseTotals {
  const totals: ExpenseTotals = { approvedCents: 0, waitingCents: 0, returnedCents: 0, byCategory: new Map() };
  for (const expense of expenses) {
    const cents = toCents(expense.amount);
    if (expense.status === "approved") {
      totals.approvedCents += cents;
      totals.byCategory.set(expense.category, (totals.byCategory.get(expense.category) ?? 0) + cents);
    } else if (expense.status === "submitted") totals.waitingCents += cents;
    else if (expense.status === "returned") totals.returnedCents += cents;
  }
  return totals;
}

/** Newest first, with returned (needs Accounting) on top. */
export function sortExpenses(expenses: ExpenseWithAllocations[]) {
  const rank: Record<ExpenseStatus, number> = { returned: 0, submitted: 1, approved: 2, voided: 3 };
  return [...expenses].sort((a, b) => rank[a.status] - rank[b.status] || b.expense_date.localeCompare(a.expense_date) || b.expense_no - a.expense_no);
}
