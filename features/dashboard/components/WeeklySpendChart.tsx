"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { formatPeso } from "@/lib/money";
import { compactPeso } from "@/features/dashboard/utils/compactPeso";
import { formatDate } from "@/lib/dates";
import type { WeekSpend } from "@/features/dashboard/utils/spendByWeek";

const ORDERS = "var(--chart-materials, #0b8f85)";
const EXPENSES = "var(--chart-labor, #6d5bd0)";
const PAD = { left: 52, right: 8, top: 22, bottom: 28 };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const short = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`;

const compact = compactPeso;

/** Up to five round ticks from 0 to just above the tallest week. */
function ticks(max: number) {
  if (max <= 0) return [0, 100_000_00];
  const raw = max / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, index) => index * step);
}

/**
 * Money spent per week, last 12 weeks, live projects (D-124): stacked columns for purchase orders
 * and for Accounting's approved expenses. Hover or tap a week for its numbers.
 */
export function WeeklySpendChart({ weeks }: { weeks: WeekSpend[] }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(560);
  const [boxHeight, setBoxHeight] = useState(220);
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(([entry]) => {
      setWidth(Math.round(entry.contentRect.width));
      setBoxHeight(Math.round(entry.contentRect.height));
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  // Fills the card, so it lines up with the chart beside it (D-126); never shorter than 220px.
  const height = Math.max(220, boxHeight);
  const totals = weeks.map((week) => week.ordersCents + week.expensesCents);
  const sum = totals.reduce((a, b) => a + b, 0);
  const yTicks = ticks(Math.max(...totals, 0));
  const top = yTicks[yTicks.length - 1];
  const plotW = Math.max(width - PAD.left - PAD.right, 40);
  const plotH = height - PAD.top - PAD.bottom;
  const slot = plotW / weeks.length;
  const barW = Math.min(36, slot * 0.62);
  const x = (index: number) => PAD.left + slot * index + (slot - barW) / 2;
  const y = (cents: number) => PAD.top + plotH * (1 - cents / top);
  const labelEvery = slot < 30 ? 3 : slot < 46 ? 2 : 1;
  const average = Math.round(sum / weeks.length);
  const week = active !== null ? weeks[active] : null;

  const onMove = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const index = Math.floor((event.clientX - rect.left - PAD.left) / slot);
    setActive(index >= 0 && index < weeks.length ? index : null);
  };

  return (
    <section aria-labelledby="wsc-heading" className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 id="wsc-heading" className="text-base font-semibold text-brand-deep">Money spent per week</h2>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-hidden>
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: ORDERS }} />Purchase orders</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: EXPENSES }} />Labor and other expenses</span>
          <span className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-muted-foreground" />Weekly average{average > 0 ? ` (${compact(average)})` : ""}</span>
        </div>
      </div>

      <div ref={boxRef} className="relative min-w-0 flex-1 overflow-hidden" style={{ minHeight: 220 }}>
        <svg width={width} height={height} role="img" className="absolute top-0 left-0 block touch-pan-y select-none"
          aria-label={`Money spent per week for the last 12 weeks, ${formatPeso(sum)} in total.`}
          onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setActive(null)}>
          {yTicks.map((tick) => (
            <g key={tick}>
              <line x1={PAD.left} x2={PAD.left + plotW} y1={y(tick)} y2={y(tick)} className="stroke-border" strokeDasharray={tick ? "2 4" : undefined} />
              <text x={PAD.left - 8} y={y(tick) + 4} textAnchor="end" className="fill-muted-foreground text-[11px] tabular-nums">{compact(tick)}</text>
            </g>
          ))}
          {weeks.map((entry, index) => {
            const base = y(0);
            const ordersTop = y(entry.ordersCents);
            const totalTop = y(entry.ordersCents + entry.expensesCents);
            const dim = active !== null && active !== index ? 0.45 : 1;
            return (
              <g key={entry.start} opacity={dim}>
                {active === index ? <rect x={PAD.left + slot * index} y={PAD.top} width={slot} height={plotH} rx={6} style={{ fill: "var(--muted, #eef2f3)" }} /> : null}
                {entry.ordersCents > 0 ? <Bar x={x(index)} y={ordersTop} w={barW} h={base - ordersTop} fill={ORDERS} rounded={entry.expensesCents === 0} /> : null}
                {entry.expensesCents > 0 ? <Bar x={x(index)} y={totalTop} w={barW} h={ordersTop - totalTop - (entry.ordersCents > 0 ? 2 : 0)} fill={EXPENSES} rounded /> : null}
                {entry.ordersCents + entry.expensesCents > 0 && slot >= 30 ? (
                  <text x={x(index) + barW / 2} y={totalTop - 5} textAnchor="middle" className="fill-foreground text-[10px] font-semibold tabular-nums">{compact(entry.ordersCents + entry.expensesCents)}</text>
                ) : null}
                {index % labelEvery === (weeks.length - 1) % labelEvery ? (
                  <text x={x(index) + barW / 2} y={height - 8} textAnchor="middle" className="fill-muted-foreground text-[11px]">{short(entry.start)}</text>
                ) : null}
              </g>
            );
          })}
          {average > 0 ? (
            <g aria-hidden>
              <line x1={PAD.left} x2={PAD.left + plotW} y1={y(average)} y2={y(average)} strokeDasharray="5 4" strokeWidth={1.5} style={{ stroke: "var(--muted-foreground, #4f5f67)" }} />
            </g>
          ) : null}
        </svg>
        {week && active !== null ? (
          <div role="status" className="pointer-events-none absolute top-0 z-10 w-56 rounded-lg border bg-popover px-3 py-2 text-xs shadow-md"
            style={{ left: Math.min(Math.max(x(active) + barW / 2 - 112, 0), width - 224) }}>
            <p className="font-semibold text-foreground">Week of {formatDate(week.start)}</p>
            <Line color={ORDERS} label="Purchase orders" cents={week.ordersCents} />
            <Line color={EXPENSES} label="Labor and other" cents={week.expensesCents} />
            <p className="mt-1 flex justify-between border-t pt-1 font-semibold"><span>Total</span><span className="tabular-nums">{formatPeso(week.ordersCents + week.expensesCents)}</span></p>
          </div>
        ) : null}
      </div>

      <div className="sr-only"><table>
        <caption>Money spent per week</caption>
        <thead><tr><th scope="col">Week of</th><th scope="col">Purchase orders</th><th scope="col">Labor and other expenses</th></tr></thead>
        <tbody>{weeks.map((entry) => <tr key={entry.start}><td>{formatDate(entry.start)}</td><td>{formatPeso(entry.ordersCents)}</td><td>{formatPeso(entry.expensesCents)}</td></tr>)}</tbody>
      </table></div>
    </section>
  );
}

/** A column segment; the top segment gets 4px rounded top corners. */
function Bar({ x, y, w, h, fill, rounded }: { x: number; y: number; w: number; h: number; fill: string; rounded: boolean }) {
  if (h <= 0) return null;
  const r = rounded ? Math.min(4, h, w / 2) : 0;
  const d = `M${x},${y + h} L${x},${y + r} Q${x},${y} ${x + r},${y} L${x + w - r},${y} Q${x + w},${y} ${x + w},${y + r} L${x + w},${y + h} Z`;
  return <path d={d} style={{ fill }} />;
}

function Line({ color, label, cents }: { color: string; label: string; cents: number }) {
  return (
    <p className="mt-1 flex justify-between gap-3">
      <span className="flex items-center gap-1.5 text-muted-foreground"><span aria-hidden className="size-2 rounded-sm" style={{ background: color }} />{label}</span>
      <span className="font-medium tabular-nums text-foreground">{formatPeso(cents)}</span>
    </p>
  );
}
