"use client";

import { Input } from "@/components/ui/input";
import { FormField, NativeSelect } from "@/components/app/FormField";
import { Notice } from "@/components/app/PageHeader";
import { formatPeso } from "@/lib/money";
import { cn } from "@/lib/utils";
import { CATEGORY_SHORT } from "@/features/accounting/utils/expenses";
import { laborAhead } from "@/features/accounting/utils/plan";
import type { ExpenseForm } from "@/features/accounting/hooks/useExpenseForm";
import { PlanBar } from "@/features/accounting/components/Bars";
import { LaborLineSelect, LaborSplitField, LineSelectField } from "@/features/accounting/components/ExpenseTargetField";
import type { ExpenseCategory, ExpenseWithAllocations } from "@/types/app";

const KIND_BUTTON: Partial<Record<ExpenseCategory, string>> = {
  labor: "Labor", subcontractor: "Subcontractor", equipment: "Equipment, fuel", permits_misc: "Permits, misc.",
};

/** "Kind of expense": one button per category (radio group). Fixed once the expense exists. */
export function ExpenseKindPicker({ form, locked }: { form: ExpenseForm; locked: boolean }) {
  return (
    <fieldset className="grid gap-1.5">
      <legend className="mb-1 text-sm font-medium">{form.categories.length === 4 ? "Kind of expense" : "Type of overhead"}</legend>
      {/* Sized by the dialog's width, not the screen's: four labels don't fit in a narrow dialog. */}
      <div className="@container">
      <div role="radiogroup" className={cn("grid grid-cols-2 gap-2", form.categories.length > 4 ? "@sm:grid-cols-3 @2xl:grid-cols-5" : "@xl:grid-cols-4")}>
        {form.categories.map((value) => {
          const active = value === form.category;
          return (
            <button key={value} type="button" role="radio" aria-checked={active} disabled={locked && !active}
              onClick={() => form.pickCategory(value)}
              className={cn(
                "min-h-10 rounded-lg border px-2 py-1.5 text-sm leading-tight font-medium focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50",
                active ? "border-primary bg-brand-soft text-brand-deep ring-1 ring-primary" : "border-input bg-card hover:bg-muted/40",
              )}>
              {KIND_BUTTON[value] ?? CATEGORY_SHORT[value]}
            </button>
          );
        })}
      </div>
      </div>
    </fieldset>
  );
}

export function ProjectSelect({ form, locked }: { form: ExpenseForm; locked: boolean }) {
  return (
    <FormField label="Project" htmlFor="expense-project">
      <NativeSelect id="expense-project" data-field="projectId" required value={form.projectId} disabled={locked} className="h-10"
        onChange={(event) => form.pickProject(event.target.value)}>
        <option value="" disabled>Choose a project…</option>
        {form.projects.map((project) => (
          <option key={project.id} value={project.id} disabled={!project.hasEstimate}>
            {project.name}{project.hasEstimate ? "" : " (no approved estimate yet)"}
          </option>
        ))}
      </NativeSelect>
    </FormField>
  );
}

/** Labor: payroll period, workers, total, labor line, and the plan bar with the labor-vs-work-done check. */
export function LaborFields({ form }: { form: ExpenseForm }) {
  const workDone = form.project?.workDone ?? null;
  const check = form.plan ? laborAhead(form.plan, form.amountCents, workDone?.percent ?? null) : null;
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Payroll period from" htmlFor="expense-from">
          <Input id="expense-from" name="periodStart" type="date" required value={form.periodStart} onChange={(e) => form.setPeriodStart(e.target.value)} />
        </FormField>
        <FormField label="to" htmlFor="expense-to">
          <Input id="expense-to" name="periodEnd" type="date" required value={form.periodEnd} min={form.periodStart || undefined}
            onChange={(e) => form.setPeriodEnd(e.target.value)} />
        </FormField>
        <FormField label="Number of workers" htmlFor="expense-workers">
          <Input id="expense-workers" name="workerCount" inputMode="numeric" required pattern="[0-9]*" value={form.workers}
            onChange={(e) => form.setWorkers(e.target.value)} />
        </FormField>
        {form.splitMode ? null : (
          <FormField label="Total labor cost" htmlFor="expense-amount">
            <Input id="expense-amount" data-field="amount" data-kind="peso" inputMode="decimal" required placeholder="₱0.00" value={form.amount} onChange={(e) => form.setAmount(e.target.value)} />
          </FormField>
        )}
      </div>
      {form.splitMode ? (
        <LaborSplitField lines={form.laborLines} split={form.split} onChange={form.setSplit} onSingle={() => form.setSplitMode(false)} />
      ) : (
        <LaborLineSelect lines={form.laborLines} value={form.laborLine} onChange={form.setLaborLine}
          onSplit={() => {
            form.setSplit(form.laborLine && form.amount ? { [form.laborLine]: form.amount } : {});
            form.setSplitMode(true);
          }} />
      )}
      {form.plan && form.planLine ? (
        <PlanBar title={`Plan for ${form.planLine.item.item_no} ${form.planLine.line.description}`} plan={form.plan} thisCents={form.amountCents}
          footer={[
            form.perWorker !== null && form.amountCents > 0 ? `${formatPeso(form.perWorker)} per worker this period.` : null,
            workDone ? `Work done on site: ${workDone.percent}%.` : "No progress update yet.",
          ].filter(Boolean).join(" ")} />
      ) : null}
      {check?.ahead && workDone ? (
        <Notice tone="warning">
          Labor would be at {Math.round(check.usedPct)}% of plan, but work done is {workDone.percent}%. The CEO will see this.
        </Notice>
      ) : null}
    </>
  );
}

/** Subcontractor, equipment, permits (project) — or any overhead type. */
export function OtherFields({ form, expense, today, overhead }: {
  form: ExpenseForm; expense?: ExpenseWithAllocations; today: string; overhead: boolean;
}) {
  return (
    <>
      {!overhead ? <LineSelectField boq={form.boq} category={form.category} value={form.target} onChange={form.setTarget} /> : null}
      {overhead ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Period from (optional)" htmlFor="expense-from">
            <Input id="expense-from" name="periodStart" type="date" value={form.periodStart} onChange={(e) => form.setPeriodStart(e.target.value)} />
          </FormField>
          <FormField label="to (optional)" htmlFor="expense-to">
            <Input id="expense-to" name="periodEnd" type="date" value={form.periodEnd} onChange={(e) => form.setPeriodEnd(e.target.value)} />
          </FormField>
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Paid to" htmlFor="expense-payee">
          <Input id="expense-payee" name="payee" maxLength={200} required={!overhead} defaultValue={expense?.payee ?? ""} />
        </FormField>
        <FormField label="Date" htmlFor="expense-date">
          <Input id="expense-date" name="expenseDate" type="date" required max={today} defaultValue={expense?.expense_date ?? today} />
        </FormField>
        <FormField label="OR / invoice no." htmlFor="expense-ref">
          <Input id="expense-ref" name="referenceNo" maxLength={100} defaultValue={expense?.reference_no ?? ""} />
        </FormField>
        <FormField label="Amount" htmlFor="expense-amount">
          <Input id="expense-amount" data-field="amount" data-kind="peso" inputMode="decimal" required placeholder="₱0.00" value={form.amount} onChange={(e) => form.setAmount(e.target.value)} />
        </FormField>
      </div>
      <FormField label={form.category === "other_overhead" ? "What was it for?" : "What was it for? (optional)"} htmlFor="expense-description">
        <Input id="expense-description" name="description" maxLength={300} required={form.category === "other_overhead"}
          defaultValue={expense?.description ?? ""} />
      </FormField>
      {form.plan && form.planLine ? (
        <PlanBar title={`Plan for ${form.planLine.item.item_no} ${form.planLine.line.description}`} plan={form.plan} thisCents={form.amountCents}
          footer={form.category === "subcontractor" ? "Subcontract payments go to the matching subcontract line." : undefined} />
      ) : null}
    </>
  );
}
