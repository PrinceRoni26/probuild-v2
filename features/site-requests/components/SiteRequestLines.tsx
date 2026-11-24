"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type DraftLine = { key: string; itemName: string; quantity: string; unit: string };

const UNITS = ["pcs", "bags", "kg", "m", "cu.m", "sq.m", "sheets", "lengths", "rolls", "gal", "boxes", "sets"];

export function SiteRequestLines({ lines, onChange }: { lines: DraftLine[]; onChange: (lines: DraftLine[]) => void }) {
  const update = (key: string, patch: Partial<DraftLine>) => onChange(lines.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  const add = () => onChange([...lines, { key: crypto.randomUUID(), itemName: "", quantity: "", unit: "" }]);
  const remove = (key: string) => onChange(lines.filter((line) => line.key !== key));

  return (
    <fieldset className="grid gap-3">
      <legend className="mb-1 text-sm font-medium">Items needed</legend>
      <datalist id="site-units">{UNITS.map((unit) => <option key={unit} value={unit} />)}</datalist>
      {lines.map((line, index) => (
        <div key={line.key} className="grid gap-2 rounded-lg border bg-muted/30 p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">Item {index + 1}</span>
            {lines.length > 1 ? (
              <Button type="button" variant="ghost" size="icon-sm" onClick={() => remove(line.key)} aria-label={`Remove item ${index + 1}`}>
                <Trash2 />
              </Button>
            ) : null}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`item-${line.key}`} className="sr-only">Item {index + 1} name</Label>
            <Input id={`item-${line.key}`} className="h-11" placeholder="e.g. Portland cement 40kg" value={line.itemName}
              maxLength={200} required onChange={(event) => update(line.key, { itemName: event.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="grid gap-1.5">
              <Label htmlFor={`qty-${line.key}`} className="text-xs">Quantity</Label>
              <Input id={`qty-${line.key}`} className="h-11 tabular-nums" inputMode="decimal" placeholder="0" value={line.quantity}
                required onChange={(event) => update(line.key, { quantity: event.target.value })} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={`unit-${line.key}`} className="text-xs">Unit</Label>
              <Input id={`unit-${line.key}`} className="h-11" list="site-units" placeholder="bags" value={line.unit}
                maxLength={40} required autoCapitalize="none" onChange={(event) => update(line.key, { unit: event.target.value })} />
            </div>
          </div>
        </div>
      ))}
      {lines.length < 20 ? (
        <Button type="button" variant="outline" className="h-11" onClick={add}>
          <Plus /> Add another item
        </Button>
      ) : null}
    </fieldset>
  );
}
