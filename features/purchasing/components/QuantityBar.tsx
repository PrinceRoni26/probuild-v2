import type { QuantitySegments } from "@/features/purchasing/utils/purchaserBoard";

const SEGMENTS = [
  { key: "received", label: "Received", className: "bg-primary" },
  { key: "issued", label: "PO issued, on the way", className: "bg-chart-2" },
  { key: "ordered", label: "Ordered, no PO yet", className: "bg-primary/30" },
] as const;

/**
 * Stacked bar: received / PO issued / ordered against the approved quantity.
 * Decorative — the numbers are always printed next to it.
 */
export function QuantityBar({ segments, className = "" }: { segments: QuantitySegments; className?: string }) {
  const total = segments.total || 1;
  return (
    <div aria-hidden className={`flex h-2 w-full overflow-hidden rounded-full bg-border ${className}`}>
      {SEGMENTS.map(({ key, className: color }) =>
        segments[key] > 0 ? <span key={key} className={color} style={{ width: `${(segments[key] / total) * 100}%` }} /> : null,
      )}
    </div>
  );
}

export function QuantityLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Bar colors">
      {SEGMENTS.map(({ key, label, className }) => (
        <li key={key} className="flex items-center gap-1.5">
          <span aria-hidden className={`size-2.5 rounded-sm ${className}`} />
          {label}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span aria-hidden className="size-2.5 rounded-sm bg-border" />
        Not ordered yet
      </li>
    </ul>
  );
}
