import { cn } from "@/lib/utils";

export type BandTile = { label: string; value: string; accent?: boolean };

/** Phone-only summary: up to three numbers on the deep-teal band. Amber value = waiting for this user. */
export function StatBand({ tiles }: { tiles: BandTile[] }) {
  return (
    <dl className="grid grid-cols-3 gap-2 rounded-xl bg-brand-deep p-2 md:hidden">
      {tiles.map((tile) => (
        <div key={tile.label} className="min-w-0 rounded-lg bg-sidebar-accent px-3 py-2">
          <dt className="text-xs text-sidebar-muted">{tile.label}</dt>
          <dd className={cn("text-xl leading-tight font-bold [overflow-wrap:anywhere] tabular-nums", tile.accent ? "text-attention" : "text-white")}>
            {tile.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
