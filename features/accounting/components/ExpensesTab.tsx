import { Notice } from "@/components/app/PageHeader";
import { PROJECT_CATEGORIES } from "@/features/accounting/utils/expenses";
import { ExpenseTotals } from "@/features/accounting/components/ExpenseTotals";
import { ExpensesList } from "@/features/accounting/components/ExpensesList";
import { getWorkDone, type ExpenseProject } from "@/features/accounting/server/getAccounting";
import type { ProjectWorkspace } from "@/features/projects/server/getProjectWorkspace";

/** Project expenses (labor, subcontractor, equipment, permits) kept by Accounting, approved by the CEO. */
export async function ExpensesTab({ workspace }: { workspace: ProjectWorkspace }) {
  const { project, viewer, approvedEstimate, expenses } = workspace;
  const forAccounting = viewer.role === "accounting";
  const canAdd = ["active", "on_hold", "completed"].includes(project.status) && Boolean(approvedEstimate);
  // Through the RPC: Accounting has no Progress tab, but sees work done % (D-048).
  const workDone = (await getWorkDone([project.id])).get(project.id) ?? null;
  const expenseProject: ExpenseProject = {
    id: project.id,
    name: project.name,
    status: project.status,
    boq: approvedEstimate?.boq ?? [],
    hasEstimate: Boolean(approvedEstimate),
    workDone,
  };
  return (
    <div className="grid gap-4">
      {!approvedEstimate ? <Notice tone="warning">Expenses are tied to the approved estimate. This project has none yet.</Notice> : null}
      <ExpenseTotals expenses={expenses} categories={PROJECT_CATEGORIES} forAccounting={forAccounting} />
      <ExpensesList expenses={expenses} role={viewer.role} canAdd={canAdd}
        scope={{ kind: "project", projects: [expenseProject], projectId: project.id, expenses }} />
    </div>
  );
}
