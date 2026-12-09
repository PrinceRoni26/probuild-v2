import type { SeriesPoint } from "@/features/progress/utils/progressSeries";

/** Pure layout for the Work done vs money spent chart: scales, ticks, paths and end labels. */

export const PAD = { left: 44, right: 92, top: 14, bottom: 30 };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Sep 15" from YYYY-MM-DD (month first, D-028). */
export function shortDate(iso: string) {
  const [, month, day] = iso.split("-").map(Number);
  return `${MONTHS[month - 1]} ${day}`;
}

export function pct(value: number, digits = 0) {
  return `${digits ? value.toFixed(digits).replace(/\.0$/, "") : Math.round(value)}%`;
}

export type ChartLayout = ReturnType<typeof layoutChart>;

export function layoutChart(points: SeriesPoint[], width: number, height: number) {
  const plotW = Math.max(width - PAD.left - PAD.right, 40);
  const plotH = height - PAD.top - PAD.bottom;
  const hasSpent = points.some((point) => point.spent !== null);

  // Y: one axis in percent, top rounded up to a step of 25 (10 when everything is small).
  const peak = Math.max(...points.flatMap((point) => [point.done, point.spent ?? 0]), 1);
  const step = peak <= 30 ? 10 : 25;
  const top = Math.min(100, Math.max(step * 2, Math.ceil((peak + step * 0.2) / step) * step));
  const yTicks = Array.from({ length: Math.floor(top / step) + 1 }, (_, index) => index * step);

  // X: real time, so uneven gaps between updates show as uneven gaps.
  const times = points.map((point) => Date.parse(`${point.date}T00:00:00Z`));
  const span = times[times.length - 1] - times[0];
  const x = (index: number) => (span <= 0 ? PAD.left + plotW / 2 : PAD.left + ((times[index] - times[0]) / span) * plotW);
  const y = (value: number) => PAD.top + (1 - value / top) * plotH;

  // Date ticks: first and last always, others only where they keep ~70px apart.
  const xTicks: number[] = [];
  points.forEach((_, index) => {
    const isEdge = index === 0 || index === points.length - 1;
    const last = xTicks[xTicks.length - 1];
    if (last === undefined || isEdge || x(index) - x(last) >= 70) {
      if (index === points.length - 1 && last !== undefined && last !== index && x(index) - x(last) < 70) xTicks.pop();
      xTicks.push(index);
    }
  });

  const line = (pick: (point: SeriesPoint) => number | null) =>
    points.map((point, index) => ({ v: pick(point), index })).filter((entry) => entry.v !== null)
      .map((entry, i) => `${i === 0 ? "M" : "L"}${x(entry.index).toFixed(1)},${y(entry.v!).toFixed(1)}`).join(" ");
  const done = line((point) => point.done);
  const spent = hasSpent ? line((point) => point.spent) : "";
  const baseY = y(0).toFixed(1);
  const firstX = x(0).toFixed(1);
  const lastX = x(points.length - 1).toFixed(1);
  // Regions above each line (to the top of the plot): used to clip the gap band so it is
  // coloured by whichever line is on top.
  const above = (path: string) => `${path} L${lastX},${PAD.top} L${firstX},${PAD.top} Z`;
  const doneArea = `${done} L${lastX},${baseY} L${firstX},${baseY} Z`;
  const band = hasSpent ? `${spent} ${done.replace(/^M/, "L").split(" ").reverse().join(" ")} Z` : "";

  // End labels: right of the last point, pushed apart so they never overlap.
  const last = points[points.length - 1];
  const labels: { key: "done" | "spent"; value: number; y: number }[] = [{ key: "done", value: last.done, y: y(last.done) }];
  if (last.spent !== null) labels.push({ key: "spent", value: last.spent, y: y(last.spent) });
  if (labels.length === 2 && Math.abs(labels[0].y - labels[1].y) < 34) {
    const mid = (labels[0].y + labels[1].y) / 2;
    const upper = labels[0].y <= labels[1].y ? 0 : 1;
    labels[upper].y = mid - 17;
    labels[1 - upper].y = mid + 17;
  }
  labels.forEach((label) => { label.y = Math.min(Math.max(label.y, PAD.top + 10), PAD.top + plotH - 6); });

  return {
    width, height, plotW, plotH, top, yTicks, xTicks, x, y, hasSpent,
    done, spent, doneArea, band, aboveDone: above(done), aboveSpent: hasSpent ? above(spent) : "",
    labelX: x(points.length - 1) + 14, labels,
  };
}

/** Index of the update nearest to a pointer x (in chart pixels). */
export function nearestIndex(layout: ChartLayout, count: number, px: number) {
  let best = 0;
  for (let index = 1; index < count; index += 1) {
    if (Math.abs(layout.x(index) - px) < Math.abs(layout.x(best) - px)) best = index;
  }
  return best;
}
