import { cn } from "@/lib/utils";

export type BandTile = { label: string; value: string; accent?: boolean };

/** Phone-only summary: up to three numbers as white cards, matching the desktop stat cards. */
export function StatBand({ tiles }: { tiles: BandTile[] }) {
  return (
    <dl className="grid grid-cols-3 gap-2 md:hidden">
      {tiles.map((tile) => (
        <div key={tile.label} className={cn("@container min-w-0 rounded-xl border bg-card px-3 py-2.5 shadow-xs", tile.accent && "border-attention/60 ring-1 ring-attention/30")}>
          <dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{tile.label}</dt>
          <dd className="mt-0.5 text-sm leading-tight font-semibold whitespace-nowrap text-foreground tabular-nums @[8rem]:text-base">{tile.value}</dd>
        </div>
      ))}
    </dl>
  );
}
