"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { FormField, NativeSelect } from "@/components/app/FormField";
import { validateFields } from "@/lib/fieldErrors";
import { formatPeso } from "@/lib/money";
import { DEFAULT_LOCATIONS } from "@/features/catalog/utils/catalogSearch";
import { draftLineCents, type DraftLine } from "@/features/estimates/utils/estimateLines";
import { FormulaPanel } from "@/features/estimates/components/FormulaPanel";
import type { FormulaBook } from "@/features/estimates/hooks/useFormulaBook";
import type { CostCategory } from "@/types/app";

const TYPES: { value: CostCategory; label: string }[] = [
  { value: "materials", label: "A. Material" },
  { value: "labor", label: "B. Labor" },
  { value: "equipment", label: "C. Equipment" },
];

type LineValues = Pick<DraftLine, "description" | "category" | "unit" | "location" | "quantity" | "unitCost" | "notes">;

/**
 * Edit one material / labor / equipment line (D-063): name, type (which A/B/C section it is
 * under), unit, location, quantity, unit cost and a note. Changes stay in this estimate; the
 * cost catalog is not changed.
 */
export function LineEditDialog({
  line, locations, formulas, onSave, onClose,
}: {
  line: DraftLine;
  /** "Use formula" for a catalog material (D-133). */
  formulas?: FormulaBook;
  locations: string[];
  onSave: (values: LineValues) => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState<LineValues>({
    description: line.description, category: line.category, unit: line.unit, location: line.location,
    quantity: line.quantity, unitCost: line.unitCost, notes: line.notes,
  });
  const [formulaOpen, setFormulaOpen] = useState(false);
  const set = <K extends keyof LineValues>(key: K, value: LineValues[K]) => setForm((current) => ({ ...current, [key]: value }));
  const cents = draftLineCents({ ...line, ...form });
  const places = [...new Set([...locations, ...DEFAULT_LOCATIONS])];
  const types = TYPES.some((type) => type.value === form.category) ? TYPES : [...TYPES, { value: form.category, label: "D. Other" }];

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validateFields(event.currentTarget)) return;
    onSave({ ...form, description: form.description.trim(), unit: form.unit.trim(), location: form.location.trim(), notes: form.notes.trim() });
    onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Edit line</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="grid gap-3" noValidate>
          <FormField label="Name" htmlFor="line-name">
            <Input id="line-name" required autoFocus maxLength={300} value={form.description} onChange={(e) => set("description", e.target.value)} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Type" htmlFor="line-type">
              <NativeSelect id="line-type" value={form.category} onChange={(e) => set("category", e.target.value as CostCategory)}>
                {types.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
              </NativeSelect>
            </FormField>
            <FormField label="Location" htmlFor="line-location">
              <Input id="line-location" list="line-locations" maxLength={120} placeholder="No location" value={form.location}
                onChange={(e) => set("location", e.target.value)} />
              <datalist id="line-locations">{places.map((place) => <option key={place} value={place} />)}</datalist>
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <FormField label="Quantity" htmlFor="line-qty">
              <Input id="line-qty" required data-kind="quantity" inputMode="decimal" className="text-right" value={form.quantity}
                onChange={(e) => set("quantity", e.target.value)} />
            </FormField>
            <FormField label="Unit" htmlFor="line-unit">
              <Input id="line-unit" required maxLength={40} value={form.unit} onChange={(e) => set("unit", e.target.value)} />
            </FormField>
            <FormField label="Unit cost (₱)" htmlFor="line-cost">
              <Input id="line-cost" required data-kind="peso" data-allow-zero inputMode="decimal" className="text-right" value={form.unitCost}
                onChange={(e) => set("unitCost", e.target.value)} />
            </FormField>
          </div>
          {formulas && line.catalogItemId ? (
            formulaOpen ? (
              <FormulaPanel catalogItemId={line.catalogItemId} itemName={form.description} unit={form.unit} book={formulas}
                onClose={() => setFormulaOpen(false)}
                onUse={(quantity) => { set("quantity", quantity); setFormulaOpen(false); }} />
            ) : (
              <button type="button" className="w-fit text-sm font-medium text-primary underline-offset-2 hover:underline" onClick={() => setFormulaOpen(true)}>
                {formulas.get(line.catalogItemId) ? "Use formula" : "Add a formula for this material"}
              </button>
            )
          ) : null}
          <FormField label="Note (optional)" htmlFor="line-note">
            <Input id="line-note" maxLength={500} placeholder="e.g. 15 days x 3 workers" value={form.notes} onChange={(e) => set("notes", e.target.value)} />
          </FormField>
          <p className="text-right text-sm">Amount <span className="ml-2 font-semibold tabular-nums">{cents === null ? "—" : formatPeso(cents)}</span></p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit">Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
