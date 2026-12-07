import type { CatalogItemRow } from "@/types/app";

/** Work types offered when adding a catalog item (D-055). Others can be typed in. */
export const WORK_TYPES = [
  "Flooring works", "Ceiling works", "Finishing works", "Waterproofing", "Scaffolding", "Canopy",
  "Ventilation", "Labor", "Equipment", "General",
] as const;

/** Areas suggested when adding a material to a BOQ item (D-055). */
export const DEFAULT_LOCATIONS = ["Common/public areas", "Comfort rooms", "Utility area"] as const;

const words = (text: string) => text.toLowerCase().split(/[^a-z0-9.]+/).filter((word) => word.length > 1);
const IGNORED = new Set(["works", "work", "general", "and", "with", "for", "the"]);

/** Scopes that are mostly people or vehicles, not materials (e.g. "SUPERVISION & MONITORING"). */
const SCOPE_HINTS: Record<string, string[]> = {
  labor: ["supervision", "monitoring", "mobilization", "demobilization", "labor", "manpower"],
  equipment: ["mobilization", "demobilization", "hauling", "equipment"],
};

/** True when the BOQ scope mentions the work type, e.g. "FLOORING WORKS" fits "Flooring works". */
export function workTypeFitsScope(workType: string, scope: string) {
  const scopeWords = new Set(words(scope));
  if (words(workType).some((word) => !IGNORED.has(word) && scopeWords.has(word))) return true;
  const hints = SCOPE_HINTS[workType.toLowerCase()] ?? [];
  return hints.some((hint) => scopeWords.has(hint));
}

/** Every typed word must appear in the item's name, work type or unit. */
export function matchesQuery(item: CatalogItemRow, query: string) {
  const haystack = `${item.name} ${item.work_type} ${item.unit}`.toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((token) => haystack.includes(token));
}

/** Active catalog items matching the query, items of the BOQ scope's work type first. */
export function searchCatalog(items: CatalogItemRow[], query: string, scope: string, limit = 60) {
  return items
    .filter((item) => item.is_active && item.category !== "subcontract" && matchesQuery(item, query))
    .map((item) => ({ item, fits: workTypeFitsScope(item.work_type, scope) }))
    .sort((a, b) => Number(b.fits) - Number(a.fits) || a.item.work_type.localeCompare(b.item.work_type) || a.item.name.localeCompare(b.item.name))
    .slice(0, limit);
}

/** Work types present in the catalog, in the WORK_TYPES order first, then the rest A–Z. */
export function workTypesOf(items: CatalogItemRow[]) {
  const present = new Set(items.map((item) => item.work_type));
  const known = WORK_TYPES.filter((type) => present.has(type));
  const extra = [...present].filter((type) => !(WORK_TYPES as readonly string[]).includes(type)).sort();
  return [...known, ...extra];
}
