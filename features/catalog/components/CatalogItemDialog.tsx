"use client";

import { useState } from "react";
import { saveCatalogItemAction, type CatalogItemInput } from "@/actions/catalog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { FormField, NativeSelect } from "@/components/app/FormField";
import { useRunAction } from "@/components/app/useRunAction";
import { COST_CATEGORIES } from "@/features/estimates/utils/estimateLines";
import { WORK_TYPES } from "@/features/catalog/utils/catalogSearch";
import type { CatalogItemRow, CostCategory } from "@/types/app";

export function catalogForm(item?: CatalogItemRow, workType = "General"): CatalogItemInput {
  return item
    ? {
        id: item.id, version: item.version, name: item.name, category: item.category, unit: item.unit,
        unitCost: Number(item.unit_cost).toFixed(2), isActive: item.is_active, workType: item.work_type, ownerSupplied: item.owner_supplied,
      }
    : { id: null, version: null, name: "", category: "materials", unit: "", unitCost: "", isActive: true, workType, ownerSupplied: false };
}

/** Add or edit one catalog item: name, work type, category, unit, unit cost (D-055). */
export function CatalogItemDialog({
  initial, workTypes, onClose,
}: {
  initial: CatalogItemInput | null;
  workTypes: string[];
  onClose: () => void;
}) {
  const [form, setForm] = useState<CatalogItemInput | null>(initial);
  const { pending, run } = useRunAction();
  const set = <K extends keyof CatalogItemInput>(key: K, value: CatalogItemInput[K]) =>
    setForm((current) => (current ? { ...current, [key]: value } : current));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!form) return;
    const ok = await run(() => saveCatalogItemAction(form), { success: "Catalog item saved." });
    if (ok) onClose();
  }

  const typeOptions = [...new Set([...WORK_TYPES, ...workTypes])];

  return (
    <Dialog open={Boolean(form)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{form?.id ? "Edit catalog item" : "New catalog item"}</DialogTitle></DialogHeader>
        {form ? (
          <form onSubmit={save} className="grid gap-3">
            <FormField label="Name" htmlFor="c-name">
              <Input id="c-name" name="name" value={form.name} onChange={(e) => set("name", e.target.value)} required maxLength={200} />
            </FormField>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Work type" htmlFor="c-work-type">
                <Input id="c-work-type" name="workType" list="c-work-types" value={form.workType}
                  onChange={(e) => set("workType", e.target.value)} required maxLength={60} />
                <datalist id="c-work-types">{typeOptions.map((type) => <option key={type} value={type} />)}</datalist>
              </FormField>
              <FormField label="Category" htmlFor="c-category">
                <NativeSelect id="c-category" name="category" value={form.category} onChange={(e) => set("category", e.target.value as CostCategory)}>
                  {COST_CATEGORIES.filter((category) => category.value !== "subcontract").map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}
                </NativeSelect>
              </FormField>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Unit" htmlFor="c-unit">
                <Input id="c-unit" name="unit" value={form.unit} onChange={(e) => set("unit", e.target.value)} required maxLength={40} />
              </FormField>
              <FormField label="Unit cost (₱)" htmlFor="c-cost">
                <Input id="c-cost" name="unitCost" data-kind="peso" data-allow-zero inputMode="decimal" value={String(form.unitCost)} onChange={(e) => set("unitCost", e.target.value)} required />
              </FormField>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.ownerSupplied} onChange={(e) => set("ownerSupplied", e.target.checked)} />
              Supplied by the owner (OSM)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.isActive} onChange={(e) => set("isActive", e.target.checked)} />
              Active (available in new estimates)
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} disabled={pending}>Cancel</Button>
              <Button type="submit" loading={pending}>{pending ? "Saving…" : "Save"}</Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
