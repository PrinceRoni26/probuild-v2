import { StatusBadge } from "@/components/app/StatusBadge";
import { formatQuantity } from "@/lib/money";
import type { PublicPlanLine } from "@/features/site-requests/types";

/** Tag, bar and "160 received · 200 requested · of 600 bag · 400 left" for one plan line. */
export function PlanProgress({ line }: { line: PublicPlanLine }) {
  const total = Math.max(line.planned ?? 0, line.requested, line.received, 1);
  return (
    <div className="grid gap-2 rounded-lg border bg-muted/30 p-3">
      <div><StatusBadge label={line.tag.label} tone={line.tag.tone} /></div>
      <div aria-hidden className="flex h-2 overflow-hidden rounded-full bg-border">
        <span className="bg-brand-deep" style={{ width: `${(line.received / total) * 100}%` }} />
        <span className="bg-chart-2" style={{ width: `${(Math.max(0, line.requested - line.received) / total) * 100}%` }} />
      </div>
      <p className="text-sm text-muted-foreground tabular-nums">
        <strong className="text-foreground">{formatQuantity(line.received)}</strong> received · {formatQuantity(line.requested)} requested
        {line.planned !== null ? <> · of {formatQuantity(line.planned)} {line.unit}</> : null}
        {line.left !== null ? (
          line.left >= 0
            ? <> · <strong className="text-foreground">{formatQuantity(line.left)} left</strong></>
            : <strong className="text-danger"> · {formatQuantity(-line.left)} above plan</strong>
        ) : null}
      </p>
    </div>
  );
}
