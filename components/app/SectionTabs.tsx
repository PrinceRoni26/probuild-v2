"use client";

import { useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { AttentionCount } from "@/components/app/StatusBadge";
import { cn } from "@/lib/utils";

/**
 * Client-side tabs for a page split into sections (D-094): only the chosen section shows.
 * The choice is kept in the address as `?section=…` without a server round trip, so Back and reload return to it.
 *
 *   const tabs = useSectionTabs(["a", "b"], "a");
 *   <SectionTabs label="…" tabs={tabs} items={[{ key: "a", label: "A", count: 3, attention: true }, …]} />
 *   <SectionPanel tabs={tabs}>{tabs.section === "a" ? … : …}</SectionPanel>
 */
export function useSectionTabs<K extends string>(keys: readonly K[], fallback: K) {
  const params = useSearchParams();
  const initial = params.get("section");
  const [section, setSection] = useState<K>(keys.includes(initial as K) ? (initial as K) : fallback);
  function choose(next: K) {
    setSection(next);
    const url = new URL(window.location.href);
    if (next === fallback) url.searchParams.delete("section"); else url.searchParams.set("section", next);
    window.history.replaceState(null, "", url);
  }
  return { section, choose };
}

/** `short`: label on phones, so every tab fits on one screen width. */
export type SectionTab<K extends string> = { key: K; label: string; short?: string; count?: number; attention?: boolean };

export function SectionTabs<K extends string>({ label, tabs, items }: {
  label: string;
  tabs: { section: K; choose: (key: K) => void };
  items: SectionTab<K>[];
}) {
  return (
    // Phones: tabs share the full width and wrap to a second row instead of hiding past the edge (D-115).
    <div role="tablist" aria-label={label} className="flex w-full gap-1 rounded-lg bg-muted p-1 max-sm:flex-wrap sm:w-fit sm:max-w-full sm:overflow-x-auto">
      {items.map((item) => {
        const active = item.key === tabs.section;
        return (
          <button key={item.key} type="button" role="tab" id={`tab-${item.key}`} aria-selected={active} aria-controls={`panel-${item.key}`}
            onClick={() => tabs.choose(item.key)}
            className={cn(
              "flex min-h-10 shrink-0 items-center gap-1.5 rounded-md max-sm:min-h-11 px-2.5 text-sm max-sm:flex-1 max-sm:basis-[calc(50%-0.25rem)] max-sm:justify-center sm:gap-2 font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:px-4",
              active ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
            )}>
            {item.short ? <><span className="sm:hidden">{item.short}</span><span className="hidden sm:inline">{item.label}</span></> : item.label}
            {item.count === undefined ? null : item.attention && item.count > 0
              ? <AttentionCount count={item.count} label={`${item.count} to do`} />
              : <span className="text-xs text-muted-foreground tabular-nums">{item.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function SectionPanel<K extends string>({ tabs, children }: { tabs: { section: K }; children: ReactNode }) {
  return <div role="tabpanel" id={`panel-${tabs.section}`} aria-labelledby={`tab-${tabs.section}`}>{children}</div>;
}
