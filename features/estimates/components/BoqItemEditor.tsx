"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPeso } from "@/lib/money";
import { boqUnitCostCents, draftBoqCents, type DraftBoqItem } from "@/features/estimates/utils/estimateLines";
import { EstimateLineRow } from "@/features/estimates/components/EstimateLineRow";
import type { EstimateEditorApi } from "@/features/estimates/hooks/useEstimateEditor";
import type { CatalogItemRow } from "@/types/app";

/** One BOQ item (scope of work, quantity, unit) and its detailed lines. */
export function BoqItemEditor({
  item, editor, catalog, isFirst, isLast,
}: {
  item: DraftBoqItem;
  editor: EstimateEditorApi;
  catalog: CatalogItemRow[];
  isFirst: boolean;
  isLast: boolean;
}) {
  const totalCents = draftBoqCents(item);
  const unitCents = boqUnitCostCents(totalCents, item.quantity);
  const label = `BOQ ${item.itemNo || "item"}`;

  return (
    <section className="grid gap-2 rounded-lg border bg-card p-3">
      <div className="grid gap-2 md:grid-cols-12 md:items-center">
        <Input aria-label={`${label} number`} className="font-semibold md:col-span-1" value={item.itemNo}
          onChange={(e) => editor.updateItem(item.key, { itemNo: e.target.value })} maxLength={20} />
        <Input aria-label={`${label} scope`} className="font-medium md:col-span-5" placeholder="Scope of work, e.g. Tile works"
          value={item.scope} onChange={(e) => editor.updateItem(item.key, { scope: e.target.value })} maxLength={300} />
        <Input aria-label={`${label} quantity`} className="md:col-span-1" inputMode="decimal" value={item.quantity}
          onChange={(e) => editor.updateItem(item.key, { quantity: e.target.value })} />
        <Input aria-label={`${label} unit`} className="md:col-span-1" value={item.unit}
          onChange={(e) => editor.updateItem(item.key, { unit: e.target.value })} maxLength={40} />
        <div className="text-right text-sm md:col-span-3">
          <p className="font-semibold tabular-nums">{formatPeso(totalCents)}</p>
          <p className="text-xs text-muted-foreground">
            {unitCents === null ? "—" : `${formatPeso(unitCents)} / ${item.unit || "unit"}`}
          </p>
        </div>
        <div className="flex justify-end gap-0.5 md:col-span-1">
          <Button type="button" variant="ghost" size="icon-xs" aria-label={`Move ${label} up`} disabled={isFirst}
            onClick={() => editor.moveItem(item.key, -1)}><ArrowUp /></Button>
          <Button type="button" variant="ghost" size="icon-xs" aria-label={`Move ${label} down`} disabled={isLast}
            onClick={() => editor.moveItem(item.key, 1)}><ArrowDown /></Button>
          <Button type="button" variant="ghost" size="icon-xs" aria-label={`Remove ${label}`}
            onClick={() => window.confirm(`Remove ${label} and its lines?`) && editor.removeItem(item.key)}><Trash2 /></Button>
        </div>
      </div>

      <div className="rounded-md bg-muted/30 px-2">
        {item.lines.map((line, index) => (
          <EstimateLineRow
            key={line.key}
            line={line}
            label={`${label} line ${index + 1}`}
            catalog={catalog}
            onChange={(patch) => editor.updateLine(item.key, line.key, patch)}
            onPickCatalog={(entry) => editor.applyCatalogItem(item.key, line.key, entry)}
            onRemove={() => editor.removeLine(item.key, line.key)}
          />
        ))}
        {item.lines.length === 0 ? <p className="py-2 text-xs text-muted-foreground">No detailed lines yet.</p> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => editor.addLine(item.key)}><Plus /> Material / labor line</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => editor.addLine(item.key, "subcontract")}><Plus /> Subcontractor quote</Button>
      </div>
    </section>
  );
}
