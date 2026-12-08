"use client";

import { useMemo, useState } from "react";
import { ChevronRight, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/app/StatusBadge";
import { formatQuantity } from "@/lib/money";
import { isFullyDelivered, type PublicPlanLine, type Suggestion } from "@/features/site-requests/types";

export type Pick = { type: "plan"; line: PublicPlanLine } | { type: "other"; name: string; unit: string };

const norm = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const matches = (text: string, words: string[]) => { const t = norm(text); return words.every((word) => t.includes(word)); };

function leftText(line: PublicPlanLine) {
  if (isFullyDelivered(line)) return `All ${formatQuantity(line.planned ?? 0)} ${line.unit} arrived`;
  if (line.left === null) return "Not on the plan";
  if (line.left <= 0) return line.received > 0 ? `All ${formatQuantity(line.planned ?? 0)} ${line.unit} requested` : "Fully requested";
  return `${formatQuantity(line.left)} ${line.unit} left`;
}

const rowClass = "flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset";

/** Search the plan first, then other known materials; anything else can be added as new. */
export function PublicPlanList({ lines, suggestions, onPick }: { lines: PublicPlanLine[]; suggestions: Suggestion[]; onPick: (pick: Pick) => void }) {
  const [query, setQuery] = useState("");
  const words = norm(query).split(" ").filter(Boolean);
  const searching = words.length > 0;

  const planHits = searching ? lines.filter((line) => matches(line.name, words)) : lines;
  const otherHits = useMemo(() => {
    if (!searching) return [];
    const onPlan = new Set(lines.map((line) => norm(line.name)));
    return suggestions.filter((s) => !onPlan.has(norm(s.name)) && matches(s.name, words)).slice(0, 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, lines, suggestions]);
  const exact = [...planHits.map((l) => l.name), ...otherHits.map((s) => s.name)].some((name) => norm(name) === norm(query));

  return (
    <section aria-label="Materials" className="grid gap-3">
      <div className="sticky top-0 z-10 -mx-4 bg-background/95 px-4 pt-1 pb-2 backdrop-blur supports-backdrop-filter:bg-background/80">
        <label htmlFor="material-search" className="sr-only">Search materials</label>
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
          <input id="material-search" type="search" inputMode="search" autoComplete="off" enterKeyHint="search"
            placeholder="Search materials, e.g. cement" value={query} onChange={(event) => setQuery(event.target.value)}
            className="h-12 w-full rounded-xl border border-input bg-card pr-11 pl-11 text-base shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-search-cancel-button]:hidden" />
          {query ? (
            <button type="button" onClick={() => setQuery("")} aria-label="Clear search"
              className="absolute top-1/2 right-1.5 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              <X className="size-4" />
            </button>
          ) : null}
        </div>
      </div>

      <button type="button" onClick={() => onPick({ type: "other", name: "", unit: "" })}
        className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-dashed border-input bg-card text-sm font-medium transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
        <Plus aria-hidden className="size-4" /> Something not on the plan
      </button>

      <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <h2 className="border-b bg-muted/50 px-4 py-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {searching ? `On the plan (${planHits.length})` : `Materials on the plan (${lines.length})`}
        </h2>
        {planHits.length === 0 ? (
          <p className="px-4 py-5 text-sm text-muted-foreground">{searching ? "Not on this site's plan." : "No material plan yet."}</p>
        ) : (
          <ul className="divide-y">
            {planHits.map((line) => (
              <li key={line.key} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{line.name}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <StatusBadge label={line.tag.label} tone={line.tag.tone} />
                    <span className="text-xs text-muted-foreground tabular-nums">{leftText(line)}</span>
                  </div>
                </div>
                {isFullyDelivered(line) ? (
                  <button type="button" onClick={() => onPick({ type: "plan", line })} aria-label={`Need more ${line.name}?`}
                    className="inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-md px-2 text-sm font-medium text-primary transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                    Need more? <ChevronRight className="size-4" aria-hidden />
                  </button>
                ) : (
                  <Button size="lg" className="h-11 shrink-0 px-5" onClick={() => onPick({ type: "plan", line })} aria-label={`Request ${line.name}`}>
                    Request
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {searching ? (
        <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
          {otherHits.length ? (
            <>
              <h2 className="border-b bg-muted/50 px-4 py-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Other materials</h2>
              <ul className="divide-y">
                {otherHits.map((s) => (
                  <li key={`${s.name}|${s.unit}`} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{s.name}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">per {s.unit} · not on the plan</p>
                    </div>
                    <Button size="lg" className="h-11 shrink-0 px-5" onClick={() => onPick({ type: "other", name: s.name, unit: s.unit })} aria-label={`Request ${s.name}`}>
                      Request
                    </Button>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {!exact ? (
            <button type="button" className={`${rowClass} ${otherHits.length ? "border-t" : ""} text-primary`}
              onClick={() => onPick({ type: "other", name: query.trim().slice(0, 200), unit: "" })}>
              <Plus aria-hidden className="size-5 shrink-0" />
              <span className="min-w-0 flex-1 font-medium">Add “{query.trim()}” as a new item</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
