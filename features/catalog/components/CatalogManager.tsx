"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { saveCatalogItemAction, type CatalogItemInput } from "@/actions/catalog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FormField, NativeSelect } from "@/components/app/FormField";
import { EmptyState } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useRunAction } from "@/components/app/useRunAction";
import { formatPesoValue } from "@/lib/money";
import { categoryLabel, COST_CATEGORIES } from "@/features/estimates/utils/estimateLines";
import type { CatalogItemRow, CostCategory } from "@/types/app";

function toForm(item?: CatalogItemRow): CatalogItemInput {
  return item
    ? { id: item.id, version: item.version, name: item.name, category: item.category, unit: item.unit, unitCost: Number(item.unit_cost).toFixed(2), isActive: item.is_active }
    : { id: null, version: null, name: "", category: "materials", unit: "", unitCost: "", isActive: true };
}

export function CatalogManager({ items }: { items: CatalogItemRow[] }) {
  const [form, setForm] = useState<CatalogItemInput | null>(null);
  const { pending, run } = useRunAction();

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!form) return;
    const ok = await run(() => saveCatalogItemAction(form), { success: "Catalog item saved." });
    if (ok) setForm(null);
  }

  const set = <K extends keyof CatalogItemInput>(key: K, value: CatalogItemInput[K]) =>
    setForm((current) => (current ? { ...current, [key]: value } : current));

  return (
    <div className="grid gap-4">
      <Button className="justify-self-start" onClick={() => setForm(toForm())}><Plus /> Add item</Button>
      {items.length === 0 ? (
        <EmptyState title="The catalog is empty.">Add materials and rates the estimators can reuse.</EmptyState>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Unit</TableHead>
                <TableHead className="text-right">Unit cost</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow key={item.id} className={item.is_active ? "" : "opacity-60"}>
                  <TableCell className="font-medium">
                    {item.name} {item.is_active ? null : <StatusBadge label="Inactive" tone="muted" />}
                  </TableCell>
                  <TableCell>{categoryLabel(item.category)}</TableCell>
                  <TableCell>{item.unit}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatPesoValue(item.unit_cost)}</TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="ghost" onClick={() => setForm(toForm(item))}>Edit</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={Boolean(form)} onOpenChange={(open) => !open && setForm(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{form?.id ? "Edit catalog item" : "New catalog item"}</DialogTitle></DialogHeader>
          {form ? (
            <form onSubmit={save} className="grid gap-3">
              <FormField label="Name" htmlFor="c-name">
                <Input id="c-name" name="name" value={form.name} onChange={(e) => set("name", e.target.value)} required maxLength={200} />
              </FormField>
              <div className="grid gap-3 sm:grid-cols-3">
                <FormField label="Category" htmlFor="c-category">
                  <NativeSelect id="c-category" name="category" value={form.category} onChange={(e) => set("category", e.target.value as CostCategory)}>
                    {COST_CATEGORIES.filter((category) => category.value !== "subcontract").map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}
                  </NativeSelect>
                </FormField>
                <FormField label="Unit" htmlFor="c-unit">
                  <Input id="c-unit" name="unit" value={form.unit} onChange={(e) => set("unit", e.target.value)} required maxLength={40} />
                </FormField>
                <FormField label="Unit cost (₱)" htmlFor="c-cost">
                  <Input id="c-cost" name="unitCost" data-kind="peso" data-allow-zero inputMode="decimal" value={String(form.unitCost)} onChange={(e) => set("unitCost", e.target.value)} required />
                </FormField>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.isActive} onChange={(e) => set("isActive", e.target.checked)} />
                Active (available in new estimates)
              </label>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setForm(null)} disabled={pending}>Cancel</Button>
                <Button type="submit" loading={pending}>{pending ? "Saving…" : "Save"}</Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
