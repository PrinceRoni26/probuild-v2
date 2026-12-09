"use client";

import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { AttentionCount, StatusBadge } from "@/components/app/StatusBadge";
import { Pagination, usePagination } from "@/components/app/Pagination";
import { formatQuantity } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { PlanLine } from "@/features/purchasing/utils/materialPlan";

export function PlanBar({ line }: { line: PlanLine }) {
  const total = Math.max(line.planned ?? 0, line.requested, line.received, 0.01);
  return (
    <div aria-hidden className="flex h-2 overflow-hidden rounded-full bg-border">
      <span className="bg-primary" style={{ width: `${(line.received / total) * 100}%` }} />
      <span className="bg-chart-2" style={{ width: `${(Math.max(0, line.requested - line.received) / total) * 100}%` }} />
    </div>
  );
}

export function Quantities({ line }: { line: PlanLine }) {
  return (
    <p className="text-xs text-muted-foreground">
      <strong className="text-foreground tabular-nums">{formatQuantity(line.received)}</strong> · {formatQuantity(line.requested)} ·{" "}
      {line.planned === null ? "—" : formatQuantity(line.planned)} {line.unit}
      {line.planned === null ? " · not on the estimate" : line.aboveBy > 0
        ? <strong className="text-danger"> · {formatQuantity(line.aboveBy)} above plan</strong>
        : line.left && line.left > 0 ? ` · ${formatQuantity(line.left)} left to request` : " · all requested"}
    </p>
  );
}

/**
 * One scope of the material plan (D-112): a header that opens and closes it, showing how many materials it has and
 * how many need the site engineer; when open, its materials 10 a page (table on wide screens, rows on phones).
 */
export function MaterialPlanGroup({ name, lines, open, onToggle, canAct, action }: {
  name: string;
  lines: PlanLine[];
  open: boolean;
  onToggle: () => void;
  canAct: boolean;
  action: (line: PlanLine) => ReactNode;
}) {
  const pages = usePagination(lines);
  const needs = lines.filter((line) => line.needsYou).length;
  const id = `scope-${name.replace(/[^a-z0-9]+/gi, "-")}`;
  return (
    <section className="border-t first:border-t-0">
      <h3>
        <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={id}
          className="flex min-h-12 w-full items-center gap-2 bg-brand-soft px-4 py-2 text-left text-sm font-semibold text-secondary-foreground transition-colors hover:bg-[color-mix(in_oklch,var(--brand-soft),var(--foreground)_5%)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset">
          <ChevronRight aria-hidden className={cn("size-4 shrink-0 transition-transform duration-200", open && "rotate-90")} />
          <span className="min-w-0 flex-1">{name}</span>
          <AttentionCount count={needs} label={`${needs} need you`} />
          <span className="shrink-0 text-xs font-normal text-muted-foreground tabular-nums">{lines.length} {lines.length === 1 ? "material" : "materials"}</span>
        </button>
      </h3>
      {open ? (
        <div id={id}>
          <table className="hidden w-full table-fixed text-sm lg:table">
            <tbody>
              {pages.pageItems.map((line) => (
                <tr key={line.key} className="border-t">
                  <td className="px-4 py-3 break-words">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      {line.name}
                      {line.aboveBy > 0 ? <StatusBadge label={`Above estimate +${formatQuantity(line.aboveBy)}`} tone="danger" /> : null}
                      {line.planned === null ? <StatusBadge label="Unplanned" tone="warning" /> : null}
                    </p>
                    <p className="text-xs text-muted-foreground">{line.refs}</p>
                  </td>
                  <td className="w-[32%] px-3 py-3"><div className="grid gap-1.5"><PlanBar line={line} /><Quantities line={line} /></div></td>
                  <td className="w-44 px-3 py-3"><StatusBadge {...line.status} /></td>
                  <td className="w-48 px-3 py-3">{action(line)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="divide-y border-t lg:hidden">
            {pages.pageItems.map((line) => (
              <li key={line.key} className="grid gap-2 px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold">{line.name}</p>
                    <p className="text-xs text-muted-foreground">{line.refs}</p>
                  </div>
                  <StatusBadge {...line.status} />
                </div>
                <PlanBar line={line} />
                <Quantities line={line} />
                {line.action.kind !== "none" && line.action.kind !== "waiting" && canAct ? <div>{action(line)}</div> : null}
              </li>
            ))}
          </ul>
          {pages.pageCount > 1 ? <div className="border-t px-3"><Pagination {...pages} label="materials" /></div> : null}
        </div>
      ) : null}
    </section>
  );
}
