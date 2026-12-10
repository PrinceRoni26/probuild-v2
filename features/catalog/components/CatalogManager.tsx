"use client";

import { useState } from "react";
import { Calculator, ChevronRight, Pencil, Plus, Search } from "lucide-react";
import type { CatalogItemInput } from "@/actions/catalog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { cn } from "@/lib/utils";
import { formatPesoValue } from "@/lib/money";
import { categoryLabel } from "@/features/estimates/utils/estimateLines";
import { matchesQuery, workTypesOf } from "@/features/catalog/utils/catalogSearch";
import { CatalogItemDialog, catalogForm } from "@/features/catalog/components/CatalogItemDialog";
import { FormulaPanel } from "@/features/estimates/components/FormulaPanel";
import { useFormulaBook, type FormulaBook } from "@/features/estimates/hooks/useFormulaBook";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { CatalogItemRow, MaterialFormulaRow } from "@/types/app";
import { FilterSelect } from "@/components/app/ListControls";
import { Pagination, usePagination } from "@/components/app/Pagination";

/**
 * Cost catalog (D-055, D-067): one folding group per work type, like the BOQ items. Groups start
 * folded; searching opens every group that has a match.
 */
export function CatalogManager({ items, formulas }: { items: CatalogItemRow[]; formulas: MaterialFormulaRow[] }) {
  const [form, setForm] = useState<CatalogItemInput | null>(null);
  // Your own material formulas (D-133, D-136): set them up here, use them in "Add material".
  const book = useFormulaBook(formulas);
  const [formulaFor, setFormulaFor] = useState<CatalogItemRow | null>(null);
  const [query, setQuery] = useState("");
  const [openTypes, setOpenTypes] = useState<Set<string>>(() => new Set());
  const [category, setCategory] = useState("");
  const [active, setActive] = useState("");

  const workTypes = workTypesOf(items);
  const searching = query.trim().length > 0 || Boolean(category) || Boolean(active);
  const keep = (item: CatalogItemRow) => matchesQuery(item, query) && (!category || item.category === category) &&
    (!active || (active === "active") === item.is_active);
  const groups = workTypes
    .map((type) => ({ type, rows: items.filter((item) => item.work_type === type && keep(item)) }))
    .filter((group) => group.rows.length > 0);
  // 8 work types a page; each open group pages its own items (D-089).
  const groupPages = usePagination(groups, { pageSize: 8, resetKey: `${query}|${category}|${active}` });
  const categories = [...new Set(items.map((item) => item.category))].map((value) => ({ value, label: categoryLabel(value) }));
  const allOpen = workTypes.every((type) => openTypes.has(type));
  const toggle = (type: string) => setOpenTypes((current) => {
    const next = new Set(current);
    if (next.has(type)) next.delete(type); else next.add(type);
    return next;
  });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-60 flex-1">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input className="pl-8" type="search" aria-label="Search the catalog" placeholder="Search items, e.g. cement, furring, skilled…"
            value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {!searching && items.length ? (
          <Button variant="ghost" onClick={() => setOpenTypes(allOpen ? new Set() : new Set(workTypes))}>{allOpen ? "Fold all" : "Open all"}</Button>
        ) : null}
        {categories.length > 1 ? <FilterSelect label="Cost type" allLabel="All" value={category} onChange={setCategory} options={categories} /> : null}
        <FilterSelect label="Status" allLabel="All" value={active} onChange={setActive}
          options={[{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]} />
        <Button onClick={() => setForm(catalogForm(undefined, "General"))}><Plus /> Add item</Button>
      </div>

      {items.length === 0 ? (
        <EmptyState title="The catalog is empty.">Add materials and rates the estimators can reuse.</EmptyState>
      ) : groups.length === 0 ? (
        <EmptyState title="No items match.">Try another word.</EmptyState>
      ) : (
        <div className="grid gap-2">
          {groupPages.pageItems.map((group) => {
            const open = searching || openTypes.has(group.type);
            return (
              <section key={group.type} className="overflow-hidden rounded-xl border bg-card shadow-xs">
                <div className={cn("flex items-center gap-2 bg-card px-4 py-2 text-foreground transition-colors", !searching && "hover:bg-muted/40", open && "border-b")}>
                  <button type="button" onClick={() => toggle(group.type)} aria-expanded={open} disabled={searching}
                    className="flex min-w-0 flex-1 items-center gap-2 self-stretch rounded-md py-1 text-left font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                    <ChevronRight className={cn("size-4 shrink-0 transition-transform", open && "rotate-90")} aria-hidden />
                    {group.type}
                    <span className="text-sm font-normal opacity-70">· {group.rows.length} {group.rows.length === 1 ? "item" : "items"}</span>
                  </button>
                  <Button size="sm" variant="outline" className="bg-background" onClick={() => setForm(catalogForm(undefined, group.type))}>
                    <Plus /> Add
                  </Button>
                </div>
                {open ? (
                  <div className="overflow-x-auto" style={{ contain: "inline-size" }}>
                    <table className="w-full min-w-[680px] text-sm">
                      <thead className="text-xs text-muted-foreground">
                        <tr className="border-b">
                          <th className="px-4 py-2 text-left font-medium">Item</th>
                          <th className="w-28 px-2 py-2 text-left font-medium">Type</th>
                          <th className="w-24 px-2 py-2 text-left font-medium">Unit</th>
                          <th className="w-32 px-2 py-2 text-right font-medium">Unit cost</th>
                          <th className="w-48" />
                        </tr>
                      </thead>
                      <GroupRows rows={group.rows} book={book} onEdit={(item) => setForm(catalogForm(item))} onFormula={setFormulaFor} />
                    </table>
                  </div>
                ) : null}
              </section>
            );
          })}
          <Pagination {...groupPages} label="work types" />
        </div>
      )}

      {formulaFor ? (
        <Dialog open onOpenChange={(open) => !open && setFormulaFor(null)}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Formula · {formulaFor.name}</DialogTitle>
              <DialogDescription>Only you see your formula. Use it in an estimate from Add material or Edit line.</DialogDescription>
            </DialogHeader>
            <FormulaPanel catalogItemId={formulaFor.id} itemName={formulaFor.name} unit={formulaFor.unit} book={book} onClose={() => setFormulaFor(null)} />
          </DialogContent>
        </Dialog>
      ) : null}
      {form ? <CatalogItemDialog key={form.id ?? `new-${form.workType}`} initial={form} workTypes={workTypes} onClose={() => setForm(null)} /> : null}
    </div>
  );
}

/** One work type's items, 10 a page. */
function GroupRows({ rows, book, onEdit, onFormula }: {
  rows: CatalogItemRow[];
  book: FormulaBook;
  onEdit: (item: CatalogItemRow) => void;
  onFormula: (item: CatalogItemRow) => void;
}) {
  const pages = usePagination(rows, { resetKey: rows.map((row) => row.id).join(",") });
  return (
    <>
      <tbody>
        {pages.pageItems.map((item) => (
          <tr key={item.id} className={cn("border-b transition-colors last:border-b-0 hover:bg-muted/40", !item.is_active && "opacity-60")}>
            <td className="px-4 py-2 font-medium">
              <span className="mr-1.5">{item.name}</span>
              {item.owner_supplied ? <StatusBadge label="OSM" tone="info" /> : null}
              {item.is_active ? null : <StatusBadge label="Inactive" tone="muted" />}
            </td>
            <td className="px-2 py-2 text-muted-foreground">{categoryLabel(item.category)}</td>
            <td className="px-2 py-2 text-muted-foreground">{item.unit}</td>
            <td className="px-2 py-2 text-right tabular-nums">{formatPesoValue(item.unit_cost)}</td>
            <td className="px-2 py-2 text-right whitespace-nowrap">
              <Button size="sm" variant="ghost" onClick={() => onFormula(item)}
                aria-label={`${book.get(item.id) ? "Your formula" : "Add a formula"} for ${item.name}`}
                className={book.get(item.id) ? "text-primary" : undefined}>
                <Calculator /> {book.get(item.id) ? "Formula" : "Add formula"}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onEdit(item)}><Pencil /> Edit</Button>
            </td>
          </tr>
        ))}
      </tbody>
      {pages.pageCount > 1 ? (
        <tfoot><tr><td colSpan={5} className="px-3"><Pagination {...pages} label="items" /></td></tr></tfoot>
      ) : null}
    </>
  );
}
