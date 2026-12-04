import { AlertTriangle } from "lucide-react";
import { formatDate } from "@/lib/dates";
import { formatPeso } from "@/lib/money";
import type { LaborDecision } from "@/features/dashboard/utils/laborDecision";

/** Labor expense numbers for the CEO (image 10): workers, per worker, previous period, plan if approved. */
export function LaborDecisionPanel({ labor }: { labor: LaborDecision }) {
  const after = labor.plan.approvedCents + labor.thisCents;
  const approvedPct = labor.plan.plannedCents > 0 ? Math.min(100, (labor.plan.approvedCents / labor.plan.plannedCents) * 100) : 0;
  const thisPct = labor.plan.plannedCents > 0 ? Math.min(100 - approvedPct, (labor.thisCents / labor.plan.plannedCents) * 100) : 0;
  return (
    <>
      <dl className="grid grid-cols-2 gap-3 p-4 text-sm">
        <div><dt className="text-xs text-muted-foreground">Workers</dt><dd className="font-semibold tabular-nums">{labor.workers ?? "Not recorded"}</dd></div>
        <div>
          <dt className="text-xs text-muted-foreground">Per worker this period</dt>
          <dd className="font-semibold tabular-nums">{labor.perWorkerCents !== null ? formatPeso(labor.perWorkerCents) : "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Previous period{labor.previous ? ` (${labor.previous.label})` : ""}</dt>
          <dd className="font-semibold tabular-nums">
            {labor.previous ? `${formatPeso(labor.previous.amountCents)}${labor.previous.workers ? ` · ${labor.previous.workers} workers` : ""}` : "First labor entry"}
          </dd>
        </div>
        <div><dt className="text-xs text-muted-foreground">Estimate line</dt><dd className="font-semibold">{labor.lineLabel}</dd></div>
      </dl>
      <div className="grid gap-2 p-4">
        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Labor plan if approved</h3>
        <div aria-hidden className="flex h-2.5 overflow-hidden rounded-full bg-border">
          <span className="bg-brand-deep" style={{ width: `${approvedPct}%` }} />
          <span className="bg-warning" style={{ width: `${thisPct}%` }} />
        </div>
        <p className="flex justify-between text-sm">
          <span className="tabular-nums">{formatPeso(after)} of {formatPeso(labor.plan.plannedCents)}</span>
          <strong className="tabular-nums">{Math.round(labor.usedPct)}% used</strong>
        </p>
        {labor.ahead && labor.workDone ? (
          <p role="note" className="flex gap-2 rounded-md border border-warning/20 bg-warning-soft px-3 py-2 text-sm text-warning">
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span>
              Labor would be at <strong>{Math.round(labor.usedPct)}% of plan</strong>, but work done is <strong>{labor.workDone.percent}%</strong>{" "}
              (last progress update {formatDate(labor.workDone.date).slice(0, 5)}).
            </span>
          </p>
        ) : labor.workDone ? (
          <p className="text-xs text-muted-foreground">Work done: {labor.workDone.percent}% (last progress update {formatDate(labor.workDone.date).slice(0, 5)}).</p>
        ) : <p className="text-xs text-muted-foreground">No progress update yet, so labor can&apos;t be compared with work done.</p>}
      </div>
    </>
  );
}
