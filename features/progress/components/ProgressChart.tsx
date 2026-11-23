import { formatDate } from "@/lib/dates";
import type { SeriesPoint } from "@/features/progress/utils/progressSeries";

const W = 640;
const H = 260;
const PAD = { left: 40, right: 24, top: 16, bottom: 30 };

/** Work done (solid) vs money spent (dashed) over time. Values are also given as text for screen readers. */
export function ProgressChart({ points }: { points: SeriesPoint[] }) {
  if (points.length === 0) {
    return <p className="py-10 text-center text-sm text-muted-foreground">The chart starts with the first progress update.</p>;
  }
  const values = points.flatMap((point) => [point.done, point.spent ?? 0]);
  const top = Math.min(100, Math.max(20, Math.ceil((Math.max(...values) + 5) / 20) * 20));
  const times = points.map((point) => Date.parse(`${point.date}T00:00:00Z`));
  const span = Math.max(times[times.length - 1] - times[0], 1);
  const x = (index: number) => (points.length === 1 ? (PAD.left + W - PAD.right) / 2 : PAD.left + ((times[index] - times[0]) / span) * (W - PAD.left - PAD.right));
  const y = (value: number) => PAD.top + (1 - value / top) * (H - PAD.top - PAD.bottom);
  const path = (pick: (point: SeriesPoint) => number | null) =>
    points.map((point, index) => ({ v: pick(point), index })).filter((entry) => entry.v !== null)
      .map((entry, i) => `${i === 0 ? "M" : "L"}${x(entry.index).toFixed(1)},${y(entry.v!).toFixed(1)}`).join(" ");
  const ticks = Array.from({ length: top / 20 + 1 }, (_, i) => i * 20);
  const last = points[points.length - 1];
  const labelEvery = Math.ceil(points.length / 6);
  const summary = `Latest: ${last.done}% done${last.spent !== null ? `, ${last.spent}% spent` : ""} on ${formatDate(last.date)}.`;

  return (
    <figure className="grid gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Work done versus money spent. ${summary}`} className="h-auto w-full">
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(tick)} y2={y(tick)} className="stroke-border" strokeWidth={1} />
            <text x={PAD.left - 8} y={y(tick) + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">{tick}%</text>
          </g>
        ))}
        {points.map((point, index) =>
          index % labelEvery === 0 || index === points.length - 1 ? (
            <text key={point.date + index} x={x(index)} y={H - 8} textAnchor="middle" className="fill-muted-foreground text-[11px]">
              {formatDate(point.date).slice(0, 5)}
            </text>
          ) : null,
        )}
        {last.spent !== null ? <path d={path((point) => point.spent)} fill="none" className="stroke-brand-deep" strokeWidth={2} strokeDasharray="6 4" /> : null}
        <path d={path((point) => point.done)} fill="none" className="stroke-primary" strokeWidth={2.5} />
        {points.map((point, index) => <circle key={index} cx={x(index)} cy={y(point.done)} r={index === points.length - 1 ? 5 : 3.5} className="fill-primary" />)}
        <text x={x(points.length - 1) - 8} y={y(last.done) - 10} textAnchor="end" className="fill-primary text-[13px] font-semibold">{last.done}% done</text>
        {last.spent !== null ? (
          <text x={x(points.length - 1) - 8} y={y(last.spent) + (last.spent > last.done ? -10 : 18)} textAnchor="end" className="fill-brand-deep text-[13px] font-semibold">
            {last.spent}% spent
          </text>
        ) : null}
      </svg>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-5 bg-primary" />Work done (progress updates)</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="w-5 border-t-2 border-dashed border-brand-deep" />Spent (from deliveries)</span>
      </figcaption>
    </figure>
  );
}
