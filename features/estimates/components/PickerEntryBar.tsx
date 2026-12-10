"use client";

import { forwardRef, useState } from "react";
import { Calculator, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/app/FormField";
import { formatPeso, lineTotalCents, parsePesoToCents, parseQuantityToHundredths } from "@/lib/money";
import { FormulaPanel } from "@/features/estimates/components/FormulaPanel";
import type { FormulaBook } from "@/features/estimates/hooks/useFormulaBook";
import type { CatalogItemRow, CostCategory } from "@/types/app";

export type EntryValues = {
  catalogItem: CatalogItemRow | null;
  name: string;
  category: CostCategory;
  unit: string;
  unitCost: string;
  quantity: string;
  saveToCatalog: boolean;
};

const NEW_ITEM_CATEGORIES: { value: CostCategory; label: string }[] = [
  { value: "materials", label: "Material" },
  { value: "labor", label: "Labor" },
  { value: "equipment", label: "Equipment" },
];

/**
 * Bottom bar of the material picker (D-057): quantity and unit cost for the picked catalog
 * item, or the details of a new item that is not in the catalog yet.
 */
export const PickerEntryBar = forwardRef<HTMLInputElement, {
  initial: EntryValues;
  busy: boolean;
  /** The viewer's material formulas (D-133); "Use formula" shows for catalog items. */
  formulas?: FormulaBook;
  onAdd: (values: EntryValues) => void;
  onCancel: () => void;
}>(function PickerEntryBar({ initial, busy, formulas, onAdd, onCancel }, firstFieldRef) {
  const [form, setForm] = useState(initial);
  const [formulaOpen, setFormulaOpen] = useState(false);
  const set = <K extends keyof EntryValues>(key: K, value: EntryValues[K]) => setForm((current) => ({ ...current, [key]: value }));
  const isNew = !form.catalogItem;
  const qty = parseQuantityToHundredths(form.quantity);
  const cost = parsePesoToCents(form.unitCost);
  const amount = qty && cost !== null ? lineTotalCents(qty, cost) : null;
  const ready = Boolean(qty && cost !== null && form.unit.trim() && form.name.trim());

  return (
    // Opens right under the row that was clicked (D-070), so the eye stays where it was.
    <form className="grid gap-3 border-b bg-brand-soft/40 px-5 py-3" onSubmit={(event) => { event.preventDefault(); if (ready && !busy) onAdd(form); }}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <span aria-hidden className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">3</span>
          {isNew ? "Describe the new item and its quantity" : "Enter the quantity, then press Enter"}
          {!isNew && form.catalogItem!.owner_supplied ? <span className="text-xs font-normal text-muted-foreground">· supplied by the owner (OSM)</span> : null}
        </p>
        <button type="button" className="text-xs text-muted-foreground underline-offset-2 hover:underline" onClick={onCancel}>Cancel</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        {/* Phones: two fields per row, so the results list keeps room above the keyboard (D-110). */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {isNew ? (
            <>
              <label className="col-span-2 grid gap-1 text-xs font-medium">Name
                <Input autoFocus value={form.name} maxLength={200} onChange={(e) => set("name", e.target.value)} />
              </label>
              <label className="grid gap-1 text-xs font-medium">Type
                <NativeSelect value={form.category} onChange={(e) => set("category", e.target.value as CostCategory)}>
                  {NEW_ITEM_CATEGORIES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </NativeSelect>
              </label>
              <label className="grid gap-1 text-xs font-medium">Unit
                <Input value={form.unit} maxLength={40} placeholder="bag, pcs, sqm…" onChange={(e) => set("unit", e.target.value)} />
              </label>
            </>
          ) : null}
          {/* One-line labels (D-080): the unit sits after the box, not in the label. */}
          <label className="grid gap-1 text-xs font-medium whitespace-nowrap">Quantity
            <span className="flex items-center gap-1.5">
              <Input ref={firstFieldRef} autoFocus={!isNew} data-kind="quantity" inputMode="decimal" className="min-w-0 text-base" value={form.quantity}
                onChange={(e) => set("quantity", e.target.value)} />
              {!isNew && form.unit ? <span className="shrink-0 text-xs font-normal text-muted-foreground">{form.unit}</span> : null}
            </span>
          </label>
          <label className="grid gap-1 text-xs font-medium whitespace-nowrap">Unit cost (₱)
            <Input data-kind="peso" data-allow-zero inputMode="decimal" className="text-base" value={form.unitCost}
              onChange={(e) => set("unitCost", e.target.value)} />
          </label>
          <div className="grid content-end gap-1 pb-2 text-xs font-medium whitespace-nowrap">Amount
            <span className="text-base font-semibold tabular-nums">{amount === null ? "—" : formatPeso(amount)}</span>
          </div>
        </div>
        <div className="flex items-end">
          <Button type="submit" disabled={!ready} loading={busy} className="w-full sm:w-auto"><Plus /> Add to estimate</Button>
        </div>
      </div>
      {!isNew && formulas ? (
        formulaOpen ? (
          <FormulaPanel catalogItemId={form.catalogItem!.id} itemName={form.name} unit={form.unit} book={formulas}
            onClose={() => setFormulaOpen(false)}
            onUse={(quantity) => { set("quantity", quantity); setFormulaOpen(false); }} />
        ) : (
          <button type="button" className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-primary underline-offset-2 hover:underline"
            onClick={() => setFormulaOpen(true)}>
            <Calculator className="size-4" aria-hidden />
            {formulas.get(form.catalogItem!.id) ? "Use formula" : "Add a formula for this material"}
          </button>
        )
      ) : null}
      {isNew ? (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.saveToCatalog} onChange={(e) => set("saveToCatalog", e.target.checked)} />
          Also save it to the cost catalog, so it can be searched next time
        </label>
      ) : null}
    </form>
  );
});
