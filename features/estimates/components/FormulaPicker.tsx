"use client";

import { useEffect, useRef, useState } from "react";
import { Search, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { STEP_RECIPES, suggestedRecipes, type StepRecipeTemplate } from "@/features/estimates/utils/stepRecipes";

/** True when every word typed is in the formula's name, group, note or keywords. */
function fits(recipe: StepRecipeTemplate, query: string) {
  const text = `${recipe.name} ${recipe.group} ${recipe.note} ${recipe.keywords.join(" ")}`.toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((word) => text.includes(word));
}

/**
 * Searchable "Choose a formula" for the notepad's Steps tab (D-149): type e.g. "chb" or "paint" to
 * narrow the ready formulas; the ones suggested for this material come first. Arrow keys and Enter
 * work; Escape closes.
 */
export function FormulaPicker({ label, itemName, onPick }: { label: string; itemName: string; onPick: (key: string) => void }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  // Close when clicking anywhere else.
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const suggested = suggestedRecipes(itemName).filter((recipe) => fits(recipe, query));
  const groups: { title: string; recipes: StepRecipeTemplate[]; suggested?: boolean }[] = [
    { title: `Suggested for ${itemName}`, recipes: suggested, suggested: true },
    ...[...new Set(STEP_RECIPES.map((recipe) => recipe.group))].map((group) => ({
      title: group,
      recipes: STEP_RECIPES.filter((recipe) => recipe.group === group && fits(recipe, query) && !suggested.includes(recipe)),
    })),
  ].filter((group) => group.recipes.length > 0);
  const flat = groups.flatMap((group) => group.recipes);

  function choose(recipe: StepRecipeTemplate) {
    onPick(recipe.key);
    setQuery("");
    setOpen(false);
  }
  function onKey(event: React.KeyboardEvent) {
    if (event.key === "Escape") { setOpen(false); return; }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setActive((index) => (flat.length ? (index + delta + flat.length) % flat.length : 0));
    } else if (event.key === "Enter" && open && flat[active]) {
      event.preventDefault();
      choose(flat[active]);
    }
  }

  return (
    <div ref={box} className="relative grid gap-1">
      <label htmlFor="formula-search" className="text-xs font-medium">{label}</label>
      <div className="flex h-10 items-center gap-2 rounded-lg border bg-card px-3 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30 max-sm:min-h-11">
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <input id="formula-search" role="combobox" aria-expanded={open} aria-controls="formula-list" autoComplete="off"
          className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-sm"
          placeholder="Search a formula, e.g. CHB, plaster, paint, rebar…" value={query}
          onFocus={() => setOpen(true)} onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true); }} onKeyDown={onKey} />
      </div>
      {open ? (
        <ul id="formula-list" role="listbox" className="absolute top-full right-0 left-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-lg border bg-popover shadow-lg">
          {groups.map((group) => (
            <li key={group.title} role="presentation">
              <p className="sticky top-0 flex items-center gap-1.5 border-b bg-muted px-3 py-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {group.suggested ? <Sparkles className="size-3.5" aria-hidden /> : null}{group.title}
              </p>
              <ul role="presentation">
                {group.recipes.map((recipe) => {
                  const index = flat.indexOf(recipe);
                  return (
                    <li key={`${group.title}-${recipe.key}`} role="option" aria-selected={index === active}>
                      <button type="button" onMouseEnter={() => setActive(index)} onClick={() => choose(recipe)}
                        className={cn("grid w-full gap-0.5 border-b px-3 py-2 text-left text-sm hover:bg-muted/60", index === active && "bg-brand-soft")}>
                        <span className="font-medium">{recipe.name}</span>
                        <span className="text-xs text-muted-foreground">{recipe.note}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
          {flat.length === 0 ? <li className="px-3 py-4 text-center text-sm text-muted-foreground">No formula matches “{query}”.</li> : null}
        </ul>
      ) : null}
    </div>
  );
}
