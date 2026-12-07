"use client";

import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/app/FormField";
import { formatPeso, toCents } from "@/lib/money";
import { COST_CATEGORIES, draftLineCents, type DraftLine } from "@/features/estimates/utils/estimateLines";
import type { CatalogItemRow, CostCategory } from "@/types/app";

export function EstimateLineRow({
  line, label, catalog, onChange, onPickCatalog, onRemove,
}: {
  line: DraftLine;
  label: string;
  catalog: CatalogItemRow[];
  onChange: (patch: Partial<DraftLine>) => void;
  onPickCatalog: (item: CatalogItemRow) => void;
  onRemove: () => void;
}) {
  const cents = draftLineCents(line);
  const isSubcontract = line.category === "subcontract";
  const aria = (field: string) => `${label} ${field}`;

  return (
    <div className="grid gap-2 border-t py-2 first:border-t-0 md:grid-cols-12 md:items-start">
      <NativeSelect aria-label={aria("cost type")} className="md:col-span-2" value={line.category}
        onChange={(e) => {
          const category = e.target.value as CostCategory;
          onChange(category === "subcontract" ? { category, unit: "lot", quantity: line.quantity || "1", catalogItemId: null } : { category });
        }}>
        {COST_CATEGORIES.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}
      </NativeSelect>

      <div className="grid gap-1 md:col-span-4">
        {!isSubcontract ? (
          <NativeSelect data-line-start aria-label={aria("catalog item")} value={line.catalogItemId ?? ""}
            onChange={(e) => {
              const item = catalog.find((entry) => entry.id === e.target.value);
              if (item) onPickCatalog(item);
              else onChange({ catalogItemId: null });
            }}>
            <option value="">Custom (not from catalog)</option>
            {catalog.filter((item) => item.category !== "subcontract").map((item) => (
              <option key={item.id} value={item.id}>{item.name} · {item.unit} · {formatPeso(toCents(item.unit_cost))}</option>
            ))}
          </NativeSelect>
        ) : null}
        <Input data-line-start={isSubcontract || undefined} aria-label={aria("description")} required placeholder={isSubcontract ? "Scope covered by the quote" : "Description"}
          value={line.description} onChange={(e) => onChange({ description: e.target.value })} maxLength={300} />
        {isSubcontract ? (
          <div className="grid grid-cols-2 gap-1">
            <Input aria-label={aria("subcontractor")} required placeholder="Subcontractor" value={line.subcontractorName}
              onChange={(e) => onChange({ subcontractorName: e.target.value })} maxLength={200} />
            <Input aria-label={aria("quote reference")} required placeholder="Quote ref." value={line.quoteRef}
              onChange={(e) => onChange({ quoteRef: e.target.value })} maxLength={100} />
          </div>
        ) : null}
      </div>

      <Input aria-label={aria("quantity")} required data-kind="quantity" className="md:col-span-1" inputMode="decimal" placeholder="Qty"
        value={line.quantity} onChange={(e) => onChange({ quantity: e.target.value })} />
      <Input aria-label={aria("unit")} required className="md:col-span-1" placeholder="Unit" value={line.unit}
        onChange={(e) => onChange({ unit: e.target.value })} maxLength={40} />
      <Input aria-label={aria("unit cost")} required data-kind="peso" data-allow-zero className="md:col-span-2" inputMode="decimal"
        placeholder={isSubcontract ? "Quoted amount" : "Unit cost"} value={line.unitCost}
        onChange={(e) => onChange({ unitCost: e.target.value })} />
      <div className="flex items-center justify-between gap-2 md:col-span-2">
        <span className="text-sm font-medium tabular-nums">{cents === null ? "—" : formatPeso(cents)}</span>
        <Button type="button" variant="ghost" size="icon-sm" onClick={onRemove} aria-label={aria("remove")} className="text-danger hover:bg-danger-soft hover:text-danger focus-visible:ring-danger/30">
          <Trash2 />
        </Button>
      </div>
    </div>
  );
}
