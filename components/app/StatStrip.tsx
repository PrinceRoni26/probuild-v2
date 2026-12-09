import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type StripItem = { label: string; value: ReactNode; accent?: boolean };

/**
 * Phone-only replacement for a row of count cards (D-114): one card, the numbers side by side with thin dividers,
 * no hint lines. `columns` 4 for short counts in one row, 2 for peso amounts (two rows). Hidden from 640px up,
 * where the full cards show.
 */
export function StatStrip({ items, columns = 4, className }: { items: StripItem[]; columns?: 2 | 4; className?: string }) {
  return (
    <dl className={cn("grid overflow-hidden rounded-xl border bg-card shadow-xs sm:hidden", columns === 4 ? "grid-cols-4" : "grid-cols-2", className)}>
      {items.map((item, index) => (
        <div key={item.label} className={cn("min-w-0 px-2.5 py-2",
          index % columns !== 0 && "border-l", index >= columns && "border-t", item.accent && "bg-attention/10")}>
          <dt className="text-[10px] leading-tight font-medium tracking-wide break-words text-muted-foreground uppercase">{item.label}</dt>
          <dd className="mt-0.5 text-sm leading-tight font-semibold break-words tabular-nums">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
