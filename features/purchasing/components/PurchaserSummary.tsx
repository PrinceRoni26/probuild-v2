"use client";

import { cn } from "@/lib/utils";
import { StatBand } from "@/components/app/StatBand";
import type { PipelineStat } from "@/features/purchasing/utils/purchaserBoard";

/**
 * Desktop: the five purchasing steps, in order, without step numbers (owner, D-103). Amber outline = steps that are the purchaser's move.
 * Each box is a filter: click to show only those requests, click again to show all (D-052).
 */
export function PipelineCards({ stats, selected, onSelect }: {
  stats: PipelineStat[];
  selected: PipelineStat["key"] | null;
  onSelect: (key: PipelineStat["key"] | null) => void;
}) {
  return (
    <ol className="hidden gap-3 md:grid md:grid-cols-3 xl:grid-cols-5" aria-label="Purchasing steps">
      {stats.map((stat) => {
        const active = stat.yourMove && stat.count > 0;
        const pressed = selected === stat.key;
        return (
          <li key={stat.key} className="flex">
            <button type="button" aria-pressed={pressed} onClick={() => onSelect(pressed ? null : stat.key)}
              className={cn("flex w-full flex-col rounded-xl border bg-card p-4 text-left shadow-xs transition-colors hover:bg-muted/40",
                "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                active && "border-primary/40", pressed && "border-primary/50 bg-brand-soft")}>
            <span className="truncate text-sm leading-snug font-semibold" title={stat.label}>
              {stat.label}
              {active ? <span className="sr-only"> (your move)</span> : null}
            </span>
            {/* Title, count, amount: the same three lines in every card, so all five are the same height (D-104: no extra words). */}
            <p className="mt-3 text-3xl leading-none font-semibold text-primary tabular-nums">
              {stat.count}<span className="sr-only"> {stat.count === 1 ? stat.noun : `${stat.noun}s`}</span>
            </p>
            <p className="mt-1 h-5 truncate text-sm text-muted-foreground tabular-nums" title={stat.detail || undefined}>
              {stat.count === 0 ? "None right now" : stat.detail}
            </p>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** Mobile: three numbers on the deep-teal band. */
export function MobileSummary({ yourMove, toPay, late }: { yourMove: number; toPay: string; late: number }) {
  const tiles = [
    { label: "Your move", value: String(yourMove), accent: yourMove > 0 },
    { label: "To pay", value: toPay.replace(/\.00$/, ""), accent: false },
    { label: "Late", value: late === 1 ? "1 item" : `${late} items`, accent: false },
  ];
  return <StatBand tiles={tiles} />;
}
