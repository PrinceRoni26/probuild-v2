"use client";

import { cn } from "@/lib/utils";

/** Segmented filter (All / Overdue / …), with optional counts. Behaves as a radio group. */
export function FilterTabs<Key extends string>({ label, options, value, onChange }: {
  label: string;
  options: { key: Key; label: string; count?: number }[];
  value: Key;
  onChange: (key: Key) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
      {options.map((option) => {
        const active = option.key === value;
        return (
          <button key={option.key} type="button" role="radio" aria-checked={active} onClick={() => onChange(option.key)}
            className={cn(
              "min-h-9 max-sm:min-h-11 rounded-md px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              active ? "bg-card font-semibold text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
            )}>
            {option.label}
            {option.count !== undefined ? <span className="ml-1.5 tabular-nums text-muted-foreground">{option.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
