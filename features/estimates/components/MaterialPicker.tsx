"use client";

import { useRef, useState } from "react";
import { ChevronLeft, MapPin, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { saveCatalogItemAction } from "@/actions/catalog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatPeso, toCents } from "@/lib/money";
import { DEFAULT_LOCATIONS, searchCatalog, WORK_TYPES, workTypeFitsScope } from "@/features/catalog/utils/catalogSearch";
import { PickerEntryBar, type EntryValues } from "@/features/estimates/components/PickerEntryBar";
import { groupIcon, TYPE_LOOK } from "@/features/estimates/components/pickerIcons";
import type { DraftBoqItem, DraftLine } from "@/features/estimates/utils/estimateLines";
import type { NoteBook } from "@/features/estimates/hooks/useNoteBook";
import type { CatalogItemRow } from "@/types/app";

type TypeFilter = "all" | "materials" | "labor" | "equipment";
const TYPE_TABS: { value: TypeFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "materials", label: "A. Material" },
  { value: "labor", label: "B. Labor" },
  { value: "equipment", label: "C. Equipment" },
];
const TYPE_NAME: Record<string, string> = { materials: "Material", labor: "Labor", equipment: "Equipment" };

export type PickedLine = Pick<DraftLine, "catalogItemId" | "description" | "category" | "unit" | "quantity" | "unitCost" | "location">;

/**
 * The one "Add material" dialog (D-055, D-057), in two steps:
 * 1. Where: the BOQ item and the location (picking a location moves on).
 * 2. Materials: only the search, the results and the quantity bar. "Change" goes back.
 * An item that is not in the catalog can be added as a new item (and saved to the catalog).
 */
export function MaterialPicker({
  boq, initialBoqKey, initialLocation, catalog, locations, canSaveToCatalog, usedIds, notes, onAdd, onClose,
}: {
  /** The viewer's own material notepads (D-141). */
  notes?: NoteBook;
  /** Catalog items already used in this estimate: listed first (D-079). */
  usedIds: string[];
  boq: DraftBoqItem[];
  initialBoqKey: string;
  /** The location last used for this BOQ item: when given, the dialog opens on the search (D-064). */
  initialLocation?: string;
  catalog: CatalogItemRow[];
  locations: string[];
  canSaveToCatalog: boolean;
  onAdd: (boqKey: string, line: PickedLine) => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState<"where" | "materials">(initialLocation === undefined ? "where" : "materials");
  const [boqKey, setBoqKey] = useState(initialBoqKey);
  const [location, setLocation] = useState(initialLocation ?? "");
  const [newPlace, setNewPlace] = useState("");
  const [query, setQuery] = useState("");
  // Which section the next line goes under: A. Material, B. Labor, C. Equipment (D-063).
  const [type, setType] = useState<TypeFilter>("all");
  const [active, setActive] = useState(0);
  // The category box picked (a work type, "Used in this estimate"…); null shows the boxes (D-151).
  const [category, setCategory] = useState<string | null>(null);
  const [entry, setEntry] = useState<EntryValues | null>(null);
  const [busy, setBusy] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const qtyRef = useRef<HTMLInputElement>(null);

  const boqItem = boq.find((item) => item.key === boqKey);
  const scope = boqItem?.scope ?? "";
  const places = [...new Set([...locations, ...DEFAULT_LOCATIONS])];
  // Organised list (D-079): used in this estimate, suggested for this BOQ item, then by work type.
  // While searching: one list of matches. Keyboard order follows the groups.
  const matches = searchCatalog(catalog, query, scope, 500);
  const typeCount = (value: TypeFilter) => matches.filter(({ item }) => value === "all" || item.category === value).length;
  const shown = matches.filter(({ item }) => type === "all" || item.category === type);
  const used = new Set(usedIds);
  // Categories (D-151): used in this estimate, suggested for this BOQ item, then the catalog's work types.
  // An item may sit in "Used" or "Suggested" and also in its own work type, so every category is complete.
  const categories: { title: string; rows: typeof shown }[] = [
    { title: "Used in this estimate", rows: shown.filter(({ item }) => used.has(item.id)) },
    { title: `Suggested for ${scope || "this BOQ item"}`, rows: shown.filter(({ fits }) => fits) },
    ...[...new Set(shown.map(({ item }) => item.work_type))].sort().map((workType) => ({
      title: workType,
      rows: shown.filter(({ item }) => item.work_type === workType),
    })),
  ].filter((group) => group.rows.length > 0);
  const inCategory = category ? categories.find((group) => group.title === category)?.rows ?? [] : null;
  // Searching looks inside the open category, else everywhere. With no search and no category: the boxes.
  const groups: { title: string; rows: typeof shown }[] = query.trim()
    ? [{ title: `${shown.length} ${shown.length === 1 ? "match" : "matches"}${category ? ` in ${category}` : ""}`, rows: inCategory ? shown.filter((row) => inCategory.includes(row)) : shown }]
    : category ? [{ title: category, rows: inCategory ?? [] }] : [];
  const showBoxes = !query.trim() && !category;
  const results = groups.flatMap((group) => group.rows);
  const rowCount = results.length + (query.trim() ? 1 : 0); // last row: add as a new item

  function goToMaterials(place: string) {
    setLocation(place.trim());
    setNewPlace("");
    setStep("materials");
  }
  function pick(item: CatalogItemRow) {
    setEntry({ catalogItem: item, name: item.name, category: item.category, unit: item.unit,
      unitCost: Number(item.unit_cost).toFixed(2), quantity: "", saveToCatalog: false });
    requestAnimationFrame(() => {
      qtyRef.current?.focus();
      qtyRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  }
  function pickNew() {
    setEntry({ catalogItem: null, name: query.trim(), category: type === "all" ? "materials" : type, unit: "", unitCost: "", quantity: "", saveToCatalog: canSaveToCatalog });
  }
  function onSearchKey(event: React.KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setActive((index) => (rowCount ? (index + delta + rowCount) % rowCount : 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (active < results.length) pick(results[active].item);
      else if (query.trim()) pickNew();
    }
  }

  async function add(values: EntryValues) {
    let catalogItemId = values.catalogItem?.id ?? null;
    if (!values.catalogItem && values.saveToCatalog && canSaveToCatalog) {
      setBusy(true);
      const workType = WORK_TYPES.find((type) => workTypeFitsScope(type, scope))
        ?? (values.category === "labor" ? "Labor" : values.category === "equipment" ? "Equipment" : "General");
      const result = await saveCatalogItemAction({
        id: null, version: null, name: values.name.trim(), category: values.category, unit: values.unit.trim(),
        unitCost: values.unitCost, isActive: true, workType, ownerSupplied: false,
      });
      setBusy(false);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      catalogItemId = result.data.id;
    }
    onAdd(boqKey, {
      catalogItemId, description: values.name.trim(), category: values.category, unit: values.unit.trim(),
      quantity: values.quantity, unitCost: values.unitCost, location,
    });
    toast.success(`Added ${values.name.trim()}.`, { duration: 1500 });
    setEntry(null);
    setQuery("");
    setActive(0);
    requestAnimationFrame(() => searchRef.current?.focus());
  }

  const entryBar = entry ? (
    <PickerEntryBar key={entry.catalogItem?.id ?? `new-${entry.name}`} ref={qtyRef} initial={entry} busy={busy} notes={notes}
      onAdd={add} onCancel={() => { setEntry(null); searchRef.current?.focus(); }} />
  ) : null;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      {/* One size for both steps, whether it opens on "Where?" or straight on the search (D-069). */}
      <DialogContent className="flex h-[min(85dvh,640px)] flex-col gap-0 overflow-hidden p-0 max-sm:h-[92dvh] sm:max-w-2xl sm:p-0">
        <DialogHeader className="shrink-0 gap-1 border-b px-5 pt-4 pb-3 pr-14">
          <DialogTitle>Add material</DialogTitle>
          {step === "where" ? (
            <DialogDescription>Where will it be used?</DialogDescription>
          ) : (
            <DialogDescription className="flex flex-wrap items-center gap-1.5">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              <span className="font-medium text-foreground">{boqItem?.scope || "BOQ item"}</span>
              <span>· {location || "No location"}</span>
              <button type="button" className="ml-1 inline-flex items-center font-medium text-primary underline-offset-2 hover:underline"
                onClick={() => { setEntry(null); setStep("where"); }}>
                <ChevronLeft className="size-3.5" aria-hidden /> Change
              </button>
            </DialogDescription>
          )}
        </DialogHeader>

        {step === "where" ? (
          <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto px-5 py-4">
            {boq.length > 1 ? (
              <ChipGroup label="BOQ item">
                {boq.map((item) => (
                  <Chip key={item.key} selected={item.key === boqKey} onClick={() => setBoqKey(item.key)}>
                    {item.itemNo} · {item.scope || "Untitled"}
                  </Chip>
                ))}
              </ChipGroup>
            ) : null}
            <ChipGroup label="Location">
              {places.map((place) => (
                <Chip key={place} onClick={() => goToMaterials(place)}>{place}</Chip>
              ))}
              <Chip muted onClick={() => goToMaterials("")}>No location</Chip>
            </ChipGroup>
            <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); if (newPlace.trim()) goToMaterials(newPlace); }}>
              <Input aria-label="New location" placeholder="Or type a new location" maxLength={120}
                value={newPlace} onChange={(e) => setNewPlace(e.target.value)} />
              <Button type="submit" variant="outline" disabled={!newPlace.trim()}>Next</Button>
            </form>
          </div>
        ) : (
        <>

          <div className="grid gap-2 px-5 py-3">
            <Step n={1}>Choose a type</Step>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Type">
              {TYPE_TABS.map((tab) => (
                <button key={tab.value} type="button" aria-pressed={type === tab.value}
                  onClick={() => { setType(tab.value); setCategory(null); setActive(0); searchRef.current?.focus(); }}
                  className={cn("rounded-full border px-3 py-1 text-sm transition-colors hover:border-primary",
                    type === tab.value && "border-primary bg-brand-soft font-medium")}>
                  {(() => { const look = TYPE_LOOK[tab.value]; return look ? <look.Icon className="mr-1 inline size-3.5 align-[-2px]" aria-hidden /> : null; })()}
                  {tab.label} <span className="text-xs text-muted-foreground tabular-nums">{typeCount(tab.value)}</span>
                </button>
              ))}
            </div>
            <Step n={2} className="mt-1">Pick a category, or search</Step>
            <div className="flex h-11 items-center gap-2 rounded-lg border bg-background px-3 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30">
              <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <input ref={searchRef} autoFocus className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
                aria-label="Search the cost catalog" placeholder="Search, e.g. cement, furring, skilled…" value={query}
                onChange={(e) => { setQuery(e.target.value); setActive(0); }} onKeyDown={onSearchKey} />
            </div>
          </div>

          {showBoxes ? (
            <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto border-t px-5 py-4 sm:grid-cols-3">
              {categories.map((group) => {
                const Icon = groupIcon(group.title);
                return (
                  <button key={group.title} type="button" onClick={() => { setCategory(group.title); setActive(0); searchRef.current?.focus(); }}
                    className="flex items-center gap-3 rounded-lg border bg-card p-3 text-left transition-colors hover:border-primary hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                    <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-md bg-brand-soft text-primary"><Icon className="size-5" /></span>
                    <span className="grid min-w-0">
                      <span className="text-sm font-medium break-words">{group.title}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">{group.rows.length} {group.rows.length === 1 ? "item" : "items"}</span>
                    </span>
                  </button>
                );
              })}
              {categories.length === 0 ? (
                <p className="col-span-full py-6 text-center text-sm text-muted-foreground">No {TYPE_NAME[type]?.toLowerCase() ?? ""} items in the catalog yet. Type a name to add one.</p>
              ) : null}
            </div>
          ) : (
          <ul role="listbox" aria-label="Catalog items" className="min-h-0 flex-1 overflow-y-auto border-t">
            {category ? (
              <li role="presentation" className="border-b px-5 py-2">
                <button type="button" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                  onClick={() => { setCategory(null); setQuery(""); setActive(0); searchRef.current?.focus(); }}>
                  <ChevronLeft className="size-4" aria-hidden /> All categories
                </button>
              </li>
            ) : null}
            {groups.map((group) => (
              <li key={group.title} role="presentation">
                <p className="sticky top-0 z-10 flex items-center gap-1.5 border-b bg-muted/80 px-5 py-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase backdrop-blur">
                  {(() => { const Icon = groupIcon(group.title); return <Icon className="size-3.5" aria-hidden />; })()}
                  {group.title}
                </p>
                <ul role="presentation">
                  {group.rows.map(({ item }) => {
                    const index = results.findIndex((row) => row.item.id === item.id);
                    return (
                      <li key={item.id} role="option" aria-selected={index === active}>
                        <button type="button" onClick={() => pick(item)} onMouseEnter={() => setActive(index)}
                          className={cn("flex w-full items-center gap-3 border-b px-5 py-2.5 text-left transition-colors hover:bg-muted/60",
                            index === active && "bg-brand-soft", entry?.catalogItem?.id === item.id && "font-semibold")}>
                          <span className="min-w-0 flex-1">
                            {item.name}
                            {item.owner_supplied ? <span className="ml-2 rounded bg-muted px-1.5 text-xs font-normal">OSM</span> : null}
                            <span className="ml-2 text-xs font-normal text-muted-foreground">{TYPE_NAME[item.category] ?? "Other"}</span>
                          </span>
                          <span className="shrink-0 text-sm tabular-nums">
                            {formatPeso(toCents(item.unit_cost))} <span className="text-muted-foreground">/ {item.unit}</span>
                          </span>
                        </button>
                        {entry?.catalogItem?.id === item.id ? entryBar : null}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}

            {query.trim() ? (
              <li role="option" aria-selected={active === results.length}>
                <button type="button" onClick={pickNew} onMouseEnter={() => setActive(results.length)}
                  className={cn("flex w-full items-center gap-2 px-5 py-3 text-left font-medium text-primary transition-colors hover:bg-muted/60", active === results.length && "bg-brand-soft")}>
                  <Plus className="size-4" aria-hidden />
                  {results.length === 0 ? "Not in the catalog. " : ""}Add “{query.trim()}” as a new item
                </button>
                {entry && !entry.catalogItem ? entryBar : null}
              </li>
            ) : null}
          </ul>
          )}

        </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ChipGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2" role="group" aria-label={label}>
      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{label}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function Chip({ selected, muted, onClick, children }: { selected?: boolean; muted?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick}
      className={cn("rounded-full border px-3 py-1.5 text-sm transition-colors hover:border-primary hover:bg-brand-soft",
        selected && "border-primary bg-brand-soft font-medium", muted && "text-muted-foreground")}>
      {children}
    </button>
  );
}

/** Numbered step label (D-080): 1 Choose a type · 2 Search or pick · 3 Quantity. */
export function Step({ n, className, children }: { n: number; className?: string; children: React.ReactNode }) {
  return (
    <p className={cn("flex items-center gap-2 text-sm font-semibold", className)}>
      <span aria-hidden className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground tabular-nums">{n}</span>
      {children}
    </p>
  );
}
