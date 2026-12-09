"use client";

import { useDeferredValue, useMemo, useState, type ReactNode } from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { PAGE_SIZE, Pagination, usePagination } from "@/components/app/Pagination";

/**
 * Search, filters and numbered pages for any list (design.md, D-089).
 *
 *   const view = useListView(rows, {
 *     search: (row) => `${row.name} ${row.client}`,
 *     filters: { status: { label: "Status", value: (row) => row.status, labels: STATUS_LABELS } },
 *   });
 *   <ListToolbar view={view} placeholder="Project or client" />
 *   {view.pages.pageItems.map(...)}
 *   <ListPagination view={view} label="projects" />
 */
export type ListFilter<T> = {
  label: string;
  /** The row's value for this filter. */
  value: (row: T) => string | null | undefined;
  /** Display labels for values; values without one show as they are. */
  labels?: Record<string, string>;
  /** Fixed option order; default: values found in the rows, sorted by label. */
  order?: string[];
  /** Text for the "everything" option, e.g. "All statuses". */
  allLabel?: string;
};

export function useListView<T>(rows: T[], { search, filters = {}, pageSize = PAGE_SIZE, resetKey = "" }: {
  search?: (row: T) => string;
  filters?: Record<string, ListFilter<T>>;
  pageSize?: number;
  resetKey?: string;
}) {
  const [query, setQuery] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const needle = useDeferredValue(query.trim().toLowerCase());

  const options = useMemo(() => {
    const result: Record<string, { value: string; label: string }[]> = {};
    for (const [key, filter] of Object.entries(filters)) {
      const found = new Set(rows.map((row) => filter.value(row)).filter((value): value is string => Boolean(value)));
      const list = filter.order ? filter.order.filter((value) => found.has(value)) : [...found];
      const labelled = list.map((value) => ({ value, label: filter.labels?.[value] ?? value }));
      result[key] = filter.order ? labelled : labelled.sort((a, b) => a.label.localeCompare(b.label));
    }
    return result;
    // Filters are declared inline by callers; their shape does not change between renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  const visible = useMemo(() => rows.filter((row) =>
    (!needle || (search?.(row) ?? "").toLowerCase().includes(needle)) &&
    Object.entries(values).every(([key, value]) => !value || filters[key]?.value(row) === value),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [rows, needle, values]);

  const pages = usePagination(visible, { pageSize, resetKey: [resetKey, needle, JSON.stringify(values)].join("|") });
  const hasFilters = Boolean(query.trim()) || Object.values(values).some(Boolean);
  return {
    query, setQuery, values, options, filters, visible, pages, hasFilters, total: rows.length, searchable: Boolean(search),
    setValue: (key: string, value: string) => setValues((current) => ({ ...current, [key]: value })),
    reset: () => { setQuery(""); setValues({}); },
  };
}

export type ListView<T> = ReturnType<typeof useListView<T>>;

/** Search box with a clear button. */
export function SearchField({ value, onChange, placeholder, label = "Search", className }: {
  value: string; onChange: (value: string) => void; placeholder?: string; label?: string; className?: string;
}) {
  return (
    <label className={cn("relative min-w-0 flex-1 max-sm:basis-full sm:max-w-xs", className)}>
      <span className="sr-only">{label}</span>
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder ?? "Search"}
        className="h-10 bg-card pr-9 pl-9 [&::-webkit-search-cancel-button]:hidden" />
      {value ? (
        <button type="button" onClick={() => onChange("")} aria-label="Clear search"
          className="absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
          <X className="size-4" aria-hidden />
        </button>
      ) : null}
    </label>
  );
}

/** One labelled filter dropdown. */
export function FilterSelect({ label, value, onChange, options, allLabel }: {
  label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[]; allLabel?: string;
}) {
  return (
    <label className="flex min-w-0 items-center gap-2 text-sm">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}
        className="h-10 min-w-0 max-w-[14rem] rounded-lg max-sm:h-11 border border-input bg-card px-3 text-sm transition-colors hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
        <option value="">{allLabel ?? "All"}</option>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );
}

/** Search + the view's filters + "Clear", in one wrapping row. Filters with fewer than 2 options are hidden. */
export function ListToolbar<T>({ view, placeholder, children, className }: {
  view: ListView<T>; placeholder?: string; children?: ReactNode; className?: string;
}) {
  const filterKeys = Object.keys(view.filters).filter((key) => (view.options[key]?.length ?? 0) > 1 || view.values[key]);
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {view.searchable ? <SearchField value={view.query} onChange={view.setQuery} placeholder={placeholder} /> : null}
      {filterKeys.map((key) => (
        <FilterSelect key={key} label={view.filters[key].label} value={view.values[key] ?? ""} allLabel={view.filters[key].allLabel}
          options={view.options[key] ?? []} onChange={(value) => view.setValue(key, value)} />
      ))}
      {children}
      {view.hasFilters ? <Button variant="ghost" size="sm" onClick={view.reset}>Clear filters</Button> : null}
    </div>
  );
}

/** Numbered pages for a list view. */
export function ListPagination<T>({ view, label }: { view: ListView<T>; label?: string }) {
  return <Pagination {...view.pages} label={label} />;
}

/** "No results" line for a filtered list, with a way back. */
export function NoMatches<T>({ view }: { view: ListView<T> }) {
  return (
    <div className="grid justify-items-center gap-2 rounded-xl border border-dashed bg-card p-6 text-center text-sm text-muted-foreground">
      Nothing matches your search or filters.
      <Button variant="outline" size="sm" onClick={view.reset}>Clear filters</Button>
    </div>
  );
}
