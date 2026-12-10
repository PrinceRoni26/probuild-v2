"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TourSlot } from "@/features/tutorial/components/TourSlot";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/app/FormField";
import { validateFields } from "@/lib/fieldErrors";
import type { DraftBoqItem } from "@/features/estimates/utils/estimateLines";

export type BoqItemValues = Pick<DraftBoqItem, "itemNo" | "scope" | "quantity" | "unit">;

/** Add or edit one BOQ item: number, scope of work, quantity and unit (D-057). */
export function BoqItemDialog({
  initial, isNew, onSave, onClose,
}: {
  initial: BoqItemValues;
  isNew: boolean;
  onSave: (values: BoqItemValues) => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState(initial);
  const set = (key: keyof BoqItemValues, value: string) => setForm((current) => ({ ...current, [key]: value }));

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validateFields(event.currentTarget)) return;
    onSave({ ...form, scope: form.scope.trim(), unit: form.unit.trim(), itemNo: form.itemNo.trim() });
    onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isNew ? "Add BOQ item" : "Edit BOQ item"}</DialogTitle>
        </DialogHeader>
        <TourSlot id="boq-dialog" />
        <form onSubmit={submit} className="grid gap-3" noValidate>
          <div className="grid grid-cols-[5rem_1fr] gap-3">
            <FormField label="Item no." htmlFor="boq-no">
              <Input id="boq-no" required maxLength={20} value={form.itemNo} onChange={(e) => set("itemNo", e.target.value)} />
            </FormField>
            <FormField label="Scope of work" htmlFor="boq-scope">
              <Input id="boq-scope" required autoFocus maxLength={300} placeholder="e.g. Flooring works"
                value={form.scope} onChange={(e) => set("scope", e.target.value)} />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Quantity" htmlFor="boq-qty">
              <Input id="boq-qty" required data-kind="quantity" inputMode="decimal" value={form.quantity}
                onChange={(e) => set("quantity", e.target.value)} />
            </FormField>
            <FormField label="Unit" htmlFor="boq-unit">
              <Input id="boq-unit" required maxLength={40} placeholder="sqm, lot, cu.m…" value={form.unit}
                onChange={(e) => set("unit", e.target.value)} />
            </FormField>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit">{isNew ? "Add BOQ item" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
