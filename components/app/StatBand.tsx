import { cn } from "@/lib/utils";

export type BandTile = { label: string; value: string; accent?: boolean };

/** Phone-only summary: up to three numbers as white cards, matching the desktop stat cards. */
export function StatBand({ tiles }: { tiles: BandTile[] }) {
  return (
    <dl className="grid grid-cols-3 gap-2 md:hidden">
      {tiles.map((tile) => (
        <div key={tile.label} className={cn("@container min-w-0 rounded-xl border bg-card px-3 py-2.5 shadow-xs", tile.accent && "border-primary/40")}>
          <dt className="text-[11px] leading-tight font-medium tracking-wide break-words text-muted-foreground uppercase">{tile.label}</dt>
          {/* Wraps instead of spilling out of the tile when the value is words ("Uy spending ahead"). */}
          <dd className="mt-0.5 text-sm leading-tight font-semibold break-words text-foreground tabular-nums @[8rem]:text-base">{tile.value}</dd>
        </div>
      ))}
    </dl>
  );
}
