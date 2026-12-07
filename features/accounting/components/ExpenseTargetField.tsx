"use client";

import { Input } from "@/components/ui/input";
import { FormField, NativeSelect } from "@/components/app/FormField";
import { Notice } from "@/components/app/PageHeader";
import { formatPeso, formatPesoValue, parsePesoToCents } from "@/lib/money";
import type { BoqItemWithLines, EstimateItemRow, ExpenseCategory } from "@/types/app";
import { LINE_FITS, type TargetValue } from "@/features/accounting/utils/targets";

type LaborLine = { line: EstimateItemRow; scope: BoqItemWithLines };

const NO_LABOR = "The approved estimate has no labor lines, so labor can't be tied to it yet.";

/** Labor: one estimate labor line (the usual case), with a link to split across several. */
export function LaborLineSelect({ lines, value, onChange, onSplit }: {
  lines: LaborLine[];
  value: string;
  onChange: (id: string) => void;
  onSplit: () => void;
}) {
  if (lines.length === 0) return <Notice tone="warning">{NO_LABOR}</Notice>;
  return (
    <div className="grid gap-1">
      <FormField label="Estimate labor line" htmlFor="expense-labor-line">
        <NativeSelect id="expense-labor-line" data-field="allocations" required value={value} className="h-10" onChange={(event) => onChange(event.target.value)}>
          {lines.map(({ line, scope }) => (
            <option key={line.id} value={line.id}>{scope.item_no} {line.description} — {formatPesoValue(line.line_total)} planned</option>
          ))}
        </NativeSelect>
      </FormField>
      {lines.length > 1 ? (
        <button type="button" onClick={onSplit}
          className="justify-self-start text-sm text-primary underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          Split across lines
        </button>
      ) : null}
    </div>
  );
}

/** Labor, split mode: the payroll total divided across the estimate's labor lines (must add up). */
export function LaborSplitField({ lines, split, onChange, onSingle }: {
  lines: LaborLine[];
  split: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
  onSingle: () => void;
}) {
  if (lines.length === 0) return <Notice tone="warning">{NO_LABOR}</Notice>;
  const total = lines.reduce((sum, { line }) => sum + (parsePesoToCents(split[line.id] ?? "") ?? 0), 0);
  return (
    <fieldset className="grid gap-2 rounded-lg border p-3">
      <legend className="px-1 text-sm font-medium">Split across the labor lines</legend>
      {lines.map(({ line, scope }) => (
        <div key={line.id} className="grid grid-cols-[minmax(0,1fr)_9rem] items-center gap-3">
          <label htmlFor={`split-${line.id}`} className="text-sm">
            {scope.item_no} · {line.description}
            <span className="block text-xs text-muted-foreground">Planned {formatPesoValue(line.line_total)}</span>
          </label>
          <Input id={`split-${line.id}`} data-kind="peso" data-allow-zero inputMode="decimal" placeholder="₱0.00" value={split[line.id] ?? ""}
            onChange={(event) => onChange({ ...split, [line.id]: event.target.value })} />
        </div>
      ))}
      <p className="flex justify-between border-t pt-2 text-sm font-semibold">
        <span>Total labor cost</span>
        <span className="tabular-nums">{formatPeso(total)}</span>
      </p>
      <button type="button" onClick={onSingle}
        className="justify-self-start text-sm text-primary underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
        Use one line instead
      </button>
    </fieldset>
  );
}

/** Subcontractor / equipment / permits: one estimate line, or a whole scope when no line fits. */
export function LineSelectField({ boq, category, value, onChange }: {
  boq: BoqItemWithLines[];
  category: ExpenseCategory;
  value: TargetValue;
  onChange: (value: TargetValue) => void;
}) {
  const fits = LINE_FITS[category] ?? (() => false);
  const allowScope = category !== "subcontractor";
  const groups = boq
    .map((item) => ({ item, lines: item.lines.filter((line) => fits(line.category)) }))
    .filter((group) => group.lines.length > 0 || allowScope);
  if (groups.length === 0) {
    return <Notice tone="warning">The approved estimate has no subcontract lines to tie this payment to.</Notice>;
  }
  return (
    <FormField label="Estimate line" htmlFor="expense-line"
      hint={allowScope ? "Pick the closest line. Use the whole scope only when no line fits." : undefined}>
      <NativeSelect id="expense-line" data-field="allocations" required value={value} className="h-10" onChange={(event) => onChange(event.target.value)}>
        <option value="" disabled>Choose…</option>
        {groups.map(({ item, lines }) => (
          <optgroup key={item.id} label={`${item.item_no} ${item.scope}`}>
            {lines.map((line) => (
              <option key={line.id} value={`line:${line.id}`}>
                {item.item_no} {line.description}{line.subcontractor_name ? ` (${line.subcontractor_name})` : ""} — {formatPesoValue(line.line_total)} planned
              </option>
            ))}
            {allowScope ? <option value={`scope:${item.id}`}>Whole scope: {item.scope}</option> : null}
          </optgroup>
        ))}
      </NativeSelect>
    </FormField>
  );
}
