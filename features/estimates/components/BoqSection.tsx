"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ChevronRight, Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatPeso } from "@/lib/money";
import { draftBoqCents, draftLineCents, groupByLocation, usedLocations, type DraftBoqItem, type DraftLine } from "@/features/estimates/utils/estimateLines";
import { LineEditDialog } from "@/features/estimates/components/LineEditDialog";
import { itemCost, parseDraftQuote } from "@/features/estimates/utils/quotation";
import type { EstimateEditorApi } from "@/features/estimates/hooks/useEstimateEditor";
import type { FormulaBook } from "@/features/estimates/hooks/useFormulaBook";

/** The DE tab's sections: A. Material cost, B. Labor, C. Equipment, then anything else. */
const SECTIONS: { letter: string; title: string; match: (line: DraftLine) => boolean }[] = [
  { letter: "A", title: "Material cost", match: (line) => line.category === "materials" },
  { letter: "B", title: "Labor", match: (line) => line.category === "labor" },
  { letter: "C", title: "Equipment", match: (line) => line.category === "equipment" },
  { letter: "D", title: "Other costs", match: (line) => !["materials", "labor", "equipment"].includes(line.category) },
];

/**
 * One BOQ item laid out like the Excel's DE tab (D-061): A/B/C sections with subtotals,
 * then total direct cost, the two indirect lines (CP, OCM) and the total cost of the item.
 * The header shows the item's total and unit cost including CP + OCM, as on the BOQ tab.
 */
export function BoqSection({
  item, editor, formulas, onEdit, open, onToggle, onAddMaterial, onCopy,
}: {
  /** The viewer's material formulas, for "Use formula" in Edit line (D-133). */
  formulas?: FormulaBook;
  /** Copies this BOQ item and its lines (D-065). */
  onCopy: () => void | Promise<void>;
  /** Opens "Add material" for this BOQ item. */
  onAddMaterial: () => void;
  item: DraftBoqItem;
  editor: EstimateEditorApi;
  onEdit: () => void;
  /** Folded, only the header and totals show (D-062). */
  open: boolean;
  onToggle: () => void;
}) {
  const label = `BOQ ${item.itemNo}`;
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const editing = item.lines.find((line) => line.key === editingKey) ?? null;
  const pct = parseDraftQuote(editor.quote) ?? { pct1: 0, pct2: 0, pct3: 0, pct3Typed: 0 };
  const cost = itemCost(draftBoqCents(item), pct);
  const sections = SECTIONS.map((section) => ({ ...section, lines: item.lines.filter(section.match) }))
    .filter((section) => section.lines.length > 0);

  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-xs">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b bg-card px-4 py-2.5 text-foreground transition-colors hover:bg-muted/40">
        <button type="button" onClick={onToggle} aria-expanded={open}
          className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5 rounded-md text-left font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <ChevronRight className={cn("size-4 shrink-0 transition-transform", open && "rotate-90")} aria-hidden />
          <span className="rounded bg-background px-1.5 text-sm tabular-nums">{item.itemNo}</span>
          <span className="min-w-0">{item.scope}</span>
          <span className="text-sm font-normal whitespace-nowrap opacity-80">· {item.quantity} {item.unit}</span>
          {item.lines.length === 0 ? <span className="font-normal"><StatusBadge label="No materials yet" tone="warning" /></span> : null}
        </button>
        <p className="text-right text-sm">
          <span className="font-semibold tabular-nums">{formatPeso(cost.totalCents)}</span>
        </p>
        <div className="flex flex-wrap gap-1">
          <Button type="button" size="sm" onClick={onAddMaterial} aria-label={`Add material to ${label}`}><Plus /> Add</Button>
          <Button type="button" variant="outline" size="sm" className="bg-background" onClick={onEdit}><Pencil /> Edit</Button>
          <Button type="button" variant="outline" size="sm" className="bg-background" onClick={onCopy}><Copy /> Duplicate</Button>
          <Button type="button" variant="outline" size="sm" className="border-danger/40 bg-background text-danger hover:bg-danger-soft hover:text-danger"
            onClick={async () => (await editor.confirm({ title: `Delete ${label}?`, description: "Its materials are deleted too.", confirmLabel: "Delete", destructive: true })) && editor.removeItem(item.key)}>
            <Trash2 /> Delete
          </Button>
        </div>
      </header>

      {open ? (
      <div className="overflow-x-auto" style={{ contain: "inline-size" }}>
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b">
              <th className="px-4 py-2 text-left font-medium">Description</th>
              <th className="w-28 px-2 py-2 text-right font-medium">Qty</th>
              <th className="w-24 px-2 py-2 text-left font-medium">Unit</th>
              <th className="w-32 px-2 py-2 text-right font-medium">Unit cost</th>
              <th className="w-36 px-2 py-2 text-right font-medium">Amount</th>
              <th className="w-44" />
            </tr>
          </thead>
          <tbody>
            {sections.length === 0 ? (
              <tr className="border-b"><td colSpan={6} className="px-4 py-3 text-sm text-muted-foreground">No materials yet.</td></tr>
            ) : null}
            {sections.map((section) => {
              const subtotal = section.lines.reduce((sum, line) => sum + (draftLineCents(line) ?? 0), 0);
              return (
                <SectionRows key={section.letter} letter={section.letter} title={section.title} lines={section.lines}
                  subtotal={subtotal} item={item} editor={editor} label={label} onEditLine={setEditingKey} />
              );
            })}
            <SumRow label="Total direct cost (A+B+C)" cents={cost.directCents} strong />
            <SumRow label={`${pct.pct1}%  ${editor.quote.indirect1Label}`} cents={cost.indirect1Cents} />
            <SumRow label={`${pct.pct2}%  ${editor.quote.indirect2Label}`} cents={cost.indirect2Cents} />
            <SumRow label={`${pct.pct3Typed}%  ${editor.quote.indirect3Label}`} cents={editor.quote.indirect3Applied ? cost.indirect3Cents : null} />
            <SumRow label="Total indirect cost (E+F+G)" cents={cost.indirectCents} strong />
            <SumRow label="Total cost item (direct + indirect cost)" cents={cost.totalCents} strong />
            <tr className="border-t bg-card font-semibold text-foreground">
              <td colSpan={4} className="px-4 py-2 font-semibold uppercase">Total cost of item ({item.itemNo})</td>
              <td className="px-2 py-2 text-right font-semibold tabular-nums">{formatPeso(cost.totalCents)}</td>
              <td />
            </tr>
          </tbody>
        </table>
      </div>
      ) : null}
      {editing ? (
        <LineEditDialog line={editing} locations={usedLocations(editor.boq)} formulas={formulas} onClose={() => setEditingKey(null)}
          onSave={(values) => { editor.updateLine(item.key, editing.key, values); toast.success(`Saved ${values.description}.`); }} />
      ) : null}
    </section>
  );
}

/** `cents` null shows "–", like a line the Excel multiplies by 0. */
function SumRow({ label, cents, strong }: { label: string; cents: number | null; strong?: boolean }) {
  return (
    <tr className={cn("border-b", strong && "bg-muted/40")}>
      <td colSpan={4} className={cn("px-4 py-1.5 text-right", strong ? "font-semibold" : "text-muted-foreground")}>{label}</td>
      <td className={cn("px-2 py-1.5 text-right tabular-nums", strong && "font-semibold")}>{cents === null ? "–" : formatPeso(cents)}</td>
      <td />
    </tr>
  );
}

function SectionRows({
  letter, title, lines, subtotal, item, editor, label, onEditLine,
}: {
  letter: string;
  title: string;
  lines: DraftLine[];
  subtotal: number;
  item: DraftBoqItem;
  editor: EstimateEditorApi;
  label: string;
  onEditLine: (key: string) => void;
}) {
  const groups = groupByLocation(lines);
  const showLocations = groups.some((group) => group.location);
  return (
    <>
      <tr className="border-b bg-muted/30">
        <td colSpan={6} className="px-4 py-1.5 text-xs font-semibold tracking-wide uppercase">{letter}. {title}</td>
      </tr>
      {groups.map((group) => (
        <LocationRows key={group.location || "none"} showHeader={showLocations} location={group.location} lines={group.lines}
          item={item} editor={editor} label={label} onEditLine={onEditLine} />
      ))}
      <tr className="border-b">
        <td colSpan={4} className="px-4 py-1.5 text-right text-xs text-muted-foreground">Sub-total</td>
        <td className="px-2 py-1.5 text-right font-medium tabular-nums">{formatPeso(subtotal)}</td>
        <td />
      </tr>
    </>
  );
}

function LocationRows({
  showHeader, location, lines, item, editor, label, onEditLine,
}: {
  showHeader: boolean;
  location: string;
  lines: DraftLine[];
  item: DraftBoqItem;
  editor: EstimateEditorApi;
  label: string;
  onEditLine: (key: string) => void;
}) {
  return (
    <>
      {showHeader ? (
        <tr>
          <td colSpan={6} className="px-6 pt-2 pb-1 text-xs font-semibold text-muted-foreground uppercase">{location || "No location"}</td>
        </tr>
      ) : null}
      {lines.map((line) => {
        const cents = draftLineCents(line);
        const name = `${label} ${line.description}`;
        return (
          <tr key={line.key} className="border-b last:border-b-0">
            <td className="py-1.5 pr-2 pl-8">
              {line.description}
              {line.notes ? <span className="ml-2 text-xs text-muted-foreground">({line.notes})</span> : null}
            </td>
            <td className="px-2 py-1.5">
              <Input aria-label={`${name} quantity`} required data-kind="quantity" inputMode="decimal" className="h-8 text-right"
                value={line.quantity} onChange={(e) => editor.updateLine(item.key, line.key, { quantity: e.target.value })} />
            </td>
            <td className="px-2 py-1.5 text-muted-foreground">{line.unit}</td>
            <td className="px-2 py-1.5">
              <Input aria-label={`${name} unit cost`} required data-kind="peso" data-allow-zero inputMode="decimal" className="h-8 text-right"
                value={line.unitCost} onChange={(e) => editor.updateLine(item.key, line.key, { unitCost: e.target.value })} />
            </td>
            <td className="px-2 py-1.5 text-right tabular-nums">{cents === null ? "—" : formatPeso(cents)}</td>
            <td className="px-2 py-1.5 text-right whitespace-nowrap">
              <Button type="button" variant="ghost" size="sm" aria-label={`Edit ${name}`} onClick={() => onEditLine(line.key)}><Pencil /> Edit</Button>
              <Button type="button" variant="ghost" size="sm" aria-label={`Delete ${name}`} className="text-danger hover:bg-danger-soft hover:text-danger"
                onClick={() => editor.removeLine(item.key, line.key)}><Trash2 /> Delete</Button>
            </td>
          </tr>
        );
      })}
    </>
  );
}
