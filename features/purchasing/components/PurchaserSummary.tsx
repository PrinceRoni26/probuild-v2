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
          <li key={stat.key}>
            <button type="button" aria-pressed={pressed} onClick={() => onSelect(pressed ? null : stat.key)}
              className={cn("w-full rounded-xl border bg-card p-4 text-left shadow-xs transition-colors hover:bg-muted/40",
                "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                active && "border-attention/70 ring-1 ring-attention/30", pressed && "border-primary bg-brand-soft ring-2 ring-primary")}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground tabular-nums">{stat.step}</span>
              {active ? <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning">Your move</span> : null}
            </div>
            <p className="mt-1 text-sm font-semibold">{stat.label}</p>
            <p className="mt-1 flex items-baseline gap-2">
              <span className="font-heading text-2xl font-semibold text-brand-deep tabular-nums">{stat.count}</span>
              <span className="truncate text-sm text-muted-foreground tabular-nums">{stat.count > 0 ? stat.detail : ""}</span>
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
