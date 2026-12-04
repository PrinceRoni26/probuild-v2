import { toCents, type Cents } from "@/lib/money";
import type { ExpenseWithAllocations } from "@/types/app";
import type { ExpenseProject } from "@/features/accounting/server/getAccounting";
import { laborGap, type LaborGap } from "@/features/accounting/utils/laborPeriods";
import { monthKey } from "@/features/accounting/utils/display";
import type { UnpaidRow } from "@/features/accounting/utils/unpaid";

/** Everything on Accounting's "Things to do" page (image 4), computed from loaded rows. Pure. */

export type LaborTodo = { project: ExpenseProject; gap: LaborGap };

export function thingsToDo(input: {
  expenses: ExpenseWithAllocations[];
  unpaid: UnpaidRow[];
  projects: ExpenseProject[];
  today: string;
}) {
  const { expenses, unpaid, projects, today } = input;
  const sum = (list: { amount: number | string }[]): Cents => list.reduce((total, row) => total + toCents(row.amount), 0);

  const returned = expenses.filter((expense) => expense.status === "returned")
    .sort((a, b) => (b.reviewed_at ?? "").localeCompare(a.reviewed_at ?? ""));
  const waiting = expenses.filter((expense) => expense.status === "submitted")
    .sort((a, b) => a.submitted_at.localeCompare(b.submitted_at));
  const month = today.slice(0, 7);
  const approvedThisMonth = expenses.filter(
    (expense) => expense.status === "approved" && expense.project_id && expense.reviewed_at && monthKey(expense.reviewed_at) === month,
  );

  const paymentsDue = unpaid.filter((row) => row.due.kind === "overdue" || row.due.kind === "soon");
  const labor: LaborTodo[] = projects
    .filter((project) => project.status === "active" && project.hasEstimate)
    .map((project) => ({ project, gap: laborGap(expenses.filter((expense) => expense.project_id === project.id), today) }))
    .filter((entry): entry is LaborTodo => entry.gap !== null);

  return {
    returned,
    waiting,
    paymentsDue,
    labor,
    tiles: {
      returnedCount: returned.length,
      dueCents: paymentsDue.reduce((total, row) => total + row.unpaidCents, 0),
      overdueCents: paymentsDue.filter((row) => row.due.kind === "overdue").reduce((total, row) => total + row.unpaidCents, 0),
      waitingCount: waiting.length,
      waitingCents: sum(waiting),
      approvedMonthCents: sum(approvedThisMonth),
    },
    /** Sidebar count: things only Accounting can move. */
    attention: returned.length + paymentsDue.length + labor.filter((entry) => entry.gap.kind !== "returned").length,
  };
}
