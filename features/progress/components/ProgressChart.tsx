"use client";

import { useEffect, useId, useRef, useState, type PointerEvent } from "react";
import { AlertTriangle } from "lucide-react";
import { formatDate } from "@/lib/dates";
import type { SeriesPoint } from "@/features/progress/utils/progressSeries";
import { PAD, layoutChart, nearestIndex, pct, shortDate } from "@/features/progress/utils/progressChartLayout";

const AHEAD_PTS = 5;

/**
 * Work done (solid) vs money spent (dashed) over time, on one percent axis (D-119).
 * The gap between the lines is shaded by whichever is ahead; hover or tap shows the values
 * for one update. A hidden table gives the same numbers to screen readers.
 */
export function ProgressChart({ points, spentLabel = "Spent" }: { points: SeriesPoint[]; spentLabel?: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const uid = useId().replace(/:/g, "");
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  if (points.length === 0) {
    return <p className="py-10 text-center text-sm text-muted-foreground">The chart starts with the first progress update.</p>;
  }

  const height = width < 480 ? 220 : 280;
  const L = layoutChart(points, width, height);
  const last = points[points.length - 1];
  const shown = active ?? null;
  const point = shown !== null ? points[shown] : null;
  const gap = point && point.spent !== null ? point.spent - point.done : null;
  const summary = `Latest update ${formatDate(last.date)}: ${pct(last.done)} work done${last.spent !== null ? `, ${pct(last.spent, 1)} spent` : ""}.`;

  const onMove = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setActive(nearestIndex(L, points.length, event.clientX - rect.left));
  };

  return (
    <figure className="grid gap-3" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
      <figcaption className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
        <span className="flex items-center gap-2">
          <svg width="22" height="8" aria-hidden><line x1="1" x2="21" y1="4" y2="4" className="stroke-chart-done" strokeWidth={2.5} strokeLinecap="round" /></svg>
          Work done (progress updates)
        </span>
        {L.hasSpent ? (
          <span className="flex items-center gap-2">
            <svg width="22" height="8" aria-hidden><line x1="1" x2="21" y1="4" y2="4" className="stroke-chart-spent" strokeWidth={2.5} strokeDasharray="5 4" strokeLinecap="round" /></svg>
            {spentLabel}
          </span>
        ) : null}
        {L.hasSpent && points.length > 1 ? (
          <span className="flex items-center gap-2">
            <span aria-hidden className="h-2.5 w-4 rounded-[3px] bg-chart-spent/15 ring-1 ring-chart-spent/30" />
            Spent ahead of work
          </span>
        ) : null}
      </figcaption>

      <div ref={boxRef} className="relative w-full min-w-0 overflow-hidden">
        <svg
          width={L.width} height={L.height} role="img" aria-label={`Work done versus money spent. ${summary}`}
          className="block touch-pan-y select-none" onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setActive(null)}
        >
          <defs>
            <clipPath id={`pc-above-done-${uid}`}><path d={L.aboveDone} /></clipPath>
            <clipPath id={`pc-above-spent-${uid}`}><path d={L.aboveSpent} /></clipPath>
            <linearGradient id={`pc-done-fill-${uid}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" className="[stop-color:var(--chart-done)]" stopOpacity={0.14} />
              <stop offset="100%" className="[stop-color:var(--chart-done)]" stopOpacity={0} />
            </linearGradient>
          </defs>

          {L.yTicks.map((tick) => (
            <g key={tick}>
              <line x1={PAD.left} x2={PAD.left + L.plotW} y1={L.y(tick)} y2={L.y(tick)} className="stroke-border" strokeWidth={1} strokeDasharray={tick === 0 ? undefined : "2 4"} />
              <text x={PAD.left - 10} y={L.y(tick) + 4} textAnchor="end" className="fill-muted-foreground text-[11px] tabular-nums">{tick}%</text>
            </g>
          ))}
          {L.xTicks.map((index) => (
            <text key={index} x={L.x(index)} y={L.height - 8} textAnchor={points.length === 1 ? "middle" : index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"}
              className="fill-muted-foreground text-[11px]">{shortDate(points[index].date)}</text>
          ))}

          {points.length > 1 ? <path d={L.doneArea} fill={`url(#pc-done-fill-${uid})`} /> : null}
          {L.hasSpent && points.length > 1 ? (
            <>
              <path d={L.band} className="fill-chart-spent/15" clipPath={`url(#pc-above-done-${uid})`} />
              <path d={L.band} className="fill-chart-done/10" clipPath={`url(#pc-above-spent-${uid})`} />
              <path d={L.spent} fill="none" className="stroke-chart-spent" strokeWidth={2} strokeDasharray="6 5" strokeLinecap="round" strokeLinejoin="round" />
            </>
          ) : null}
          {points.length > 1 ? <path d={L.done} fill="none" className="stroke-chart-done" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" /> : null}

          {shown !== null ? <line x1={L.x(shown)} x2={L.x(shown)} y1={PAD.top} y2={PAD.top + L.plotH} className="stroke-muted-foreground/50" strokeWidth={1} /> : null}

          {points.map((entry, index) => {
            const big = index === points.length - 1 || index === shown;
            return (
              <g key={entry.date + index}>
                {entry.spent !== null ? <circle cx={L.x(index)} cy={L.y(entry.spent)} r={big ? 5 : 3.5} className="fill-chart-spent stroke-card" strokeWidth={2} /> : null}
                <circle cx={L.x(index)} cy={L.y(entry.done)} r={big ? 5.5 : 4} className="fill-chart-done stroke-card" strokeWidth={2} />
              </g>
            );
          })}

          {L.labels.map((label) => (
            <text key={label.key} x={L.labelX} y={label.y + 4} className="fill-foreground text-[12px] font-semibold tabular-nums">
              {pct(label.value)} <tspan className="fill-muted-foreground font-normal">{label.key === "done" ? "done" : "spent"}</tspan>
            </text>
          ))}
        </svg>

        {point && shown !== null ? (
          <div
            role="status"
            className="pointer-events-none absolute top-1 z-10 w-48 rounded-lg border bg-popover px-3 py-2 text-xs shadow-md"
            style={{ left: Math.min(Math.max(L.x(shown) - 96, 0), L.width - 192) }}
          >
            <p className="font-semibold text-foreground">{formatDate(point.date)}</p>
            <p className="mt-1 flex justify-between gap-3"><span className="flex items-center gap-1.5 text-muted-foreground"><span aria-hidden className="h-0.5 w-3 bg-chart-done" />Work done</span><span className="font-semibold tabular-nums text-foreground">{pct(point.done, 1)}</span></p>
            {point.spent !== null ? (
              <p className="flex justify-between gap-3"><span className="flex items-center gap-1.5 text-muted-foreground"><span aria-hidden className="w-3 border-t-2 border-dashed border-chart-spent" />Spent</span><span className="font-semibold tabular-nums text-foreground">{pct(point.spent, 1)}</span></p>
            ) : null}
            {gap !== null && gap >= AHEAD_PTS ? (
              <p className="mt-1 flex items-center gap-1 font-medium text-warning"><AlertTriangle aria-hidden className="size-3.5" />Spending ahead of the work</p>
            ) : null}
          </div>
        ) : null}
      </div>

      {points.length === 1 ? <p className="text-xs text-muted-foreground">The trend line appears after the next progress update.</p> : null}
      <details className="group rounded-lg bg-muted/50 px-3 py-2 text-sm">
        <summary className="cursor-pointer font-medium text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">How to read this chart</summary>
        <ul className="mt-2 grid list-disc gap-1 pl-5 text-muted-foreground">
          <li>Each dot is one progress update posted by the site engineer. Hover or tap a dot to see its numbers.</li>
          <li><span className="font-medium text-foreground">Green line:</span> how much of the whole job is done, as reported in that update.</li>
          <li><span className="font-medium text-foreground">Orange dashed line:</span> how much of the cost budget had been spent by that date.</li>
          <li>The two lines should rise together. When orange is above green (shaded), money is going out faster than the work.
            Check what was bought early or went over the plan.</li>
        </ul>
      </details>

      <div className="sr-only"><table>
        <caption>Work done and money spent at each progress update</caption>
        <thead><tr><th scope="col">Date</th><th scope="col">Work done</th><th scope="col">Spent</th></tr></thead>
        <tbody>
          {points.map((entry, index) => (
            <tr key={entry.date + index}><td>{formatDate(entry.date)}</td><td>{pct(entry.done, 1)}</td><td>{entry.spent !== null ? pct(entry.spent, 1) : "—"}</td></tr>
          ))}
        </tbody>
      </table></div>
    </figure>
  );
}
