"use client";

import { useState } from "react";
import { manilaToday } from "@/lib/dates";
import { parsePesoToCents } from "@/lib/money";
import type { BoqItemWithLines, ExpenseCategory, ExpenseWithAllocations } from "@/types/app";
import type { ExpenseProject } from "@/features/accounting/server/getAccounting";
import { OVERHEAD_CATEGORIES, PROJECT_CATEGORIES } from "@/features/accounting/utils/expenses";
import { linePlan, perWorkerCents } from "@/features/accounting/utils/plan";
import { suggestedPeriod } from "@/features/accounting/utils/laborPeriods";
import { defaultTarget, type TargetValue } from "@/features/accounting/utils/targets";

export type ExpenseFormScope =
  | {
      kind: "project";
      projects: ExpenseProject[];
      /** Preselected project; null lets Accounting choose. */
      projectId: string | null;
      /** Every expense of these projects, for the plan bar and the suggested payroll period. */
      expenses: ExpenseWithAllocations[];
    }
  | { kind: "overhead" };

const laborLinesOf = (boq: BoqItemWithLines[]) =>
  boq.flatMap((item) => item.lines.filter((line) => line.category === "labor").map((line) => ({ line, scope: item })));

function startTarget(expense: ExpenseWithAllocations | undefined, boq: BoqItemWithLines[], category: ExpenseCategory): TargetValue {
  const first = expense?.category !== "labor" ? expense?.allocations[0] : undefined;
  if (first) return first.estimate_item_id ? `line:${first.estimate_item_id}` : `scope:${first.boq_item_id}`;
  return defaultTarget(boq, category);
}

/** State and derived numbers for the add/fix expense form (D-045, D-048). */
export function useExpenseForm(scope: ExpenseFormScope, expense?: ExpenseWithAllocations, initialCategory?: ExpenseCategory) {
  const categories = scope.kind === "project" ? PROJECT_CATEGORIES : OVERHEAD_CATEGORIES;
  const projects = scope.kind === "project" ? scope.projects : [];
  const allExpenses = scope.kind === "project" ? scope.expenses : [];
  const firstProject = expense?.project_id ?? (scope.kind === "project" ? scope.projectId ?? projects.find((p) => p.hasEstimate)?.id ?? "" : "");
  const startCategory = expense?.category ?? initialCategory ?? categories[0];
  const startBoq = projects.find((p) => p.id === firstProject)?.boq ?? [];
  const existingLabor = expense?.category === "labor" ? expense.allocations.filter((a) => a.estimate_item_id) : [];
  const suggested = expense ? null : suggestedPeriod(allExpenses.filter((e) => e.project_id === firstProject), manilaToday());

  const [category, setCategory] = useState<ExpenseCategory>(startCategory);
  const [projectId, setProjectId] = useState(firstProject);
  const [target, setTarget] = useState<TargetValue>(() => startTarget(expense, startBoq, startCategory));
  const [laborLine, setLaborLine] = useState(existingLabor[0]?.estimate_item_id ?? laborLinesOf(startBoq)[0]?.line.id ?? "");
  const [splitMode, setSplitMode] = useState(existingLabor.length > 1);
  const [split, setSplit] = useState<Record<string, string>>(() =>
    Object.fromEntries(existingLabor.map((a) => [a.estimate_item_id!, Number(a.amount).toFixed(2)])));
  const [amount, setAmount] = useState(expense ? Number(expense.amount).toFixed(2) : "");
  const [workers, setWorkers] = useState(expense?.worker_count ? String(expense.worker_count) : "");
  const [periodStart, setPeriodStart] = useState(expense?.period_start ?? suggested?.from ?? "");
  const [periodEnd, setPeriodEnd] = useState(expense?.period_end ?? suggested?.to ?? "");

  const project = projects.find((p) => p.id === projectId) ?? null;
  const boq = project?.boq ?? [];
  const projectExpenses = allExpenses.filter((e) => e.project_id === projectId);
  const laborLines = laborLinesOf(boq);
  const isLabor = category === "labor";
  const splitCents = Object.values(split).reduce((sum, value) => sum + (parsePesoToCents(value) ?? 0), 0);
  const amountCents = isLabor && splitMode ? splitCents : parsePesoToCents(amount) ?? 0;
  const workerCount = Number.parseInt(workers, 10);

  const planLineId = isLabor ? (splitMode ? null : laborLine || null) : target.startsWith("line:") ? target.slice(5) : null;
  const plan = planLineId ? linePlan(boq, projectExpenses, planLineId, expense?.id) : null;
  const planLine = planLineId ? boq.flatMap((item) => item.lines.map((line) => ({ line, item }))).find((e) => e.line.id === planLineId) ?? null : null;

  function pickCategory(next: ExpenseCategory) {
    setCategory(next);
    if (scope.kind === "project" && next !== "labor") setTarget(defaultTarget(boq, next));
  }

  function pickProject(next: string) {
    setProjectId(next);
    const nextBoq = projects.find((p) => p.id === next)?.boq ?? [];
    setTarget(defaultTarget(nextBoq, category));
    setLaborLine(laborLinesOf(nextBoq)[0]?.line.id ?? "");
    setSplit({});
    setSplitMode(false);
    const nextPeriod = suggestedPeriod(allExpenses.filter((e) => e.project_id === next), manilaToday());
    setPeriodStart(nextPeriod?.from ?? "");
    setPeriodEnd(nextPeriod?.to ?? "");
  }

  /** Allocation rows sent to save_expense. */
  function allocations() {
    if (scope.kind !== "project") return [];
    if (isLabor) {
      if (!splitMode) return laborLine ? [{ estimateItemId: laborLine, amount: (amountCents / 100).toFixed(2) }] : [];
      return Object.entries(split)
        .filter(([, value]) => (parsePesoToCents(value) ?? 0) > 0)
        .map(([estimateItemId, value]) => ({ estimateItemId, amount: value }));
    }
    if (target.startsWith("line:")) return [{ estimateItemId: target.slice(5) }];
    if (target.startsWith("scope:")) return [{ boqItemId: target.slice(6) }];
    return [];
  }

  /** Labor has no separate "date paid" field: the period's end (or today, if the period ends later). */
  const laborDate = periodEnd && periodEnd < manilaToday() ? periodEnd : manilaToday();

  return {
    categories, category, pickCategory, projects, projectId, pickProject, project, boq, projectExpenses, isLabor,
    target, setTarget, laborLines, laborLine, setLaborLine, splitMode, setSplitMode, split, setSplit,
    amount, setAmount, amountCents, workers, setWorkers, workerCount: Number.isFinite(workerCount) ? workerCount : null,
    periodStart, setPeriodStart, periodEnd, setPeriodEnd, laborDate,
    plan, planLine, perWorker: perWorkerCents(amountCents, Number.isFinite(workerCount) ? workerCount : null),
    allocations,
  };
}

export type ExpenseForm = ReturnType<typeof useExpenseForm>;
