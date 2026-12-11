"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/app/FormField";
import { textAt } from "@/features/estimates/utils/clientBoq/detect";
import type { ColumnMap } from "@/features/estimates/utils/clientBoq/types";
import type { ClientFormatState } from "@/features/estimates/hooks/useClientFormat";

export const SELECT = "h-9 w-full rounded-lg border border-input bg-card px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 max-sm:min-h-11";

/** 1 -> A, 27 -> AA. */
export const colLetter = (col: number): string => (col > 26 ? colLetter(Math.floor((col - 1) / 26)) : "") + String.fromCharCode(65 + ((col - 1) % 26));

const FIELDS: { key: keyof ColumnMap; label: string; optional?: boolean }[] = [
  { key: "itemNo", label: "Item no." },
  { key: "description", label: "Description" },
  { key: "quantity", label: "Quantity" },
  { key: "unit", label: "Unit" },
  { key: "cost", label: "Unit cost" },
  { key: "total", label: "Total (optional)", optional: true },
];

/**
 * Checks the client's sheet (D-150) in plain words: what Probuild found and what the download
 * will look like. The header row and column pickers stay hidden unless the guess is wrong.
 */
export function ClientBoqMapStep({ state }: { state: ClientFormatState }) {
  const { grid, headerRow, columns, layout } = state;
  const [editing, setEditing] = useState(false);
  if (!grid) return null;
  const showPickers = editing || !layout;
  const headings = FIELDS.map((field) => (columns[field.key] ? textAt(grid, headerRow, columns[field.key]!) : "")).filter(Boolean);
  const width = Math.max(...grid.rows.slice(Math.max(0, headerRow - 1), headerRow + 5).map((row) => row.length), 1);
  const options = Array.from({ length: width }, (_, i) => i + 1);
  const label = (col: number) => `${colLetter(col)} · ${textAt(grid, headerRow, col) || "(empty)"}`.slice(0, 40);

  return (
    <div className="grid gap-4">
      {layout ? (
        <div className="grid gap-3 rounded-lg border bg-muted/40 p-3 text-sm">
          <p className="flex items-start gap-2 font-medium">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
            <span>Found the client&apos;s table: {headings.join(", ")}</span>
          </p>
          <div className="grid gap-1">
            <p className="font-medium">Your download will look like this:</p>
            <ul className="grid list-disc gap-1 pl-5 text-muted-foreground">
              <li>Their heading, notes and signatures stay. Details such as Subject and Location are filled in for each project.</li>
              <li>Their item list is replaced with your BOQ items, with the materials and labor listed under each.</li>
              <li>Their totals are replaced with your total, discount, VAT and grand total.</li>
            </ul>
          </div>
          {!editing ? (
            <button type="button" className="justify-self-start text-sm font-medium text-primary underline underline-offset-2"
              onClick={() => setEditing(true)}>
              Columns look wrong? Change them
            </button>
          ) : null}
        </div>
      ) : null}

      {showPickers ? (
        <div className="grid gap-3">
          {!layout ? <p className="text-sm text-muted-foreground">Probuild could not find the table by itself. Tell it which row has the headings and which column is which.</p> : null}
          <FormField label="Row with the headings" htmlFor="cf-header" hint="e.g. the row with ITEM, DESCRIPTION, QTY" className="max-w-48">
            <Input id="cf-header" type="number" min={1} max={grid.rows.length} value={headerRow}
              onChange={(e) => state.changeHeaderRow(Math.min(Math.max(1, Number(e.target.value) || 1), grid.rows.length))} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            {FIELDS.map((field) => (
              <FormField key={field.key} label={field.label} htmlFor={`cf-${field.key}`}>
                <select id={`cf-${field.key}`} className={SELECT} value={columns[field.key] ?? ""}
                  onChange={(e) => state.setColumns({ ...columns, [field.key]: e.target.value ? Number(e.target.value) : field.optional ? null : undefined })}>
                  <option value="">{field.optional ? "None" : "Choose…"}</option>
                  {options.map((col) => <option key={col} value={col}>{label(col)}</option>)}
                </select>
              </FormField>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
