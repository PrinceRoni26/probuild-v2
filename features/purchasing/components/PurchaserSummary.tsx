"use client";

import { cn } from "@/lib/utils";
import { StatBand } from "@/components/app/StatBand";
import type { PipelineStat } from "@/features/purchasing/utils/purchaserBoard";

/**
 * Desktop: the five purchasing steps. Amber outline = steps that are the purchaser's move.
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
            <div className="flex items-center gap-2">
              <span aria-hidden className={cn("grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums",
                stat.count > 0 ? "bg-brand-soft text-primary" : "bg-muted text-muted-foreground")}>{stat.step}</span>
              <span className="min-w-0 flex-1 truncate text-sm leading-snug font-semibold" title={stat.label}>
                <span className="sr-only">Step {stat.step}: </span>{stat.label}
                {active ? <span className="sr-only"> (your move)</span> : null}
              </span>
            </div>
            {/* Same three lines in every card (title, count, amount), so all five cards are the same height. */}
            <p className="mt-3 flex items-baseline gap-1.5">
              <span className="text-3xl leading-none font-semibold text-primary tabular-nums">{stat.count}</span>
              <span className="text-sm text-muted-foreground">{stat.count === 1 ? stat.noun : `${stat.noun}s`}</span>
            </p>
            <p className={cn("mt-1 h-5 truncate text-sm tabular-nums", stat.count > 0 && stat.detail ? "font-medium" : "text-muted-foreground")}
              title={stat.detail || undefined}>
              {stat.count === 0 ? "None right now" : stat.detail || "No amount yet"}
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
