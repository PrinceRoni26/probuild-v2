import { formatPeso, type Cents } from "@/lib/money";
import { cn } from "@/lib/utils";
import { pctOf, type PlanNumbers } from "@/features/accounting/utils/plan";

const clamp = (value: number) => Math.max(0, Math.min(100, value));

/** Paid so far (fill) with a marker at the value of what was delivered. Values are also in the text beside it. */
export function PaidBar({ totalCents, paidCents, deliveredCents, className }: {
  totalCents: Cents; paidCents: Cents; deliveredCents: Cents; className?: string;
}) {
  const paid = clamp(pctOf(paidCents, totalCents));
  const delivered = clamp(pctOf(deliveredCents, totalCents));
  return (
    <div aria-hidden className={cn("relative h-2 rounded-full bg-border", className)}>
      <span className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${paid}%` }} />
      {deliveredCents > 0 ? <span className="absolute -top-1 -bottom-1 w-0.5 bg-danger" style={{ left: `calc(${delivered}% - 1px)` }} /> : null}
    </div>
  );
}

/** Small approved-of-planned bar for the kind cards; lighter part = waiting for the CEO. */
export function KindBar({ plannedCents, approvedCents, waitingCents }: { plannedCents: Cents; approvedCents: Cents; waitingCents: Cents }) {
  const approved = clamp(pctOf(approvedCents, plannedCents));
  const waiting = clamp(pctOf(waitingCents, plannedCents));
  return (
    <div aria-hidden className="flex h-1.5 overflow-hidden rounded-full bg-border">
      <span className="bg-primary" style={{ width: `${approved}%` }} />
      <span className="bg-info/50" style={{ width: `${Math.min(waiting, 100 - approved)}%` }} />
    </div>
  );
}

/**
 * "Plan for this line": approved so far, this expense, left on the plan.
 * Used in the expense form (Accounting) and the CEO's decision card.
 */
export function PlanBar({ title, plan, thisCents, footer }: {
  title: string;
  plan: PlanNumbers;
  thisCents: Cents;
  footer?: React.ReactNode;
}) {
  const leftCents = plan.plannedCents - plan.approvedCents - thisCents;
  const approved = clamp(pctOf(plan.approvedCents, plan.plannedCents));
  const mine = clamp(Math.min(pctOf(thisCents, plan.plannedCents), 100 - approved));
  return (
    <section aria-label={title} className="grid gap-2 rounded-lg border bg-card p-3">
      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</p>
      <div aria-hidden className="flex h-2 overflow-hidden rounded-full bg-border">
        <span className="bg-primary" style={{ width: `${approved}%` }} />
        <span className="bg-chart-2" style={{ width: `${mine}%` }} />
      </div>
      <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
        <div><dt className="text-muted-foreground">Approved so far</dt><dd className="text-sm font-semibold tabular-nums">{formatPeso(plan.approvedCents)}</dd></div>
        <div><dt className="text-muted-foreground">This expense</dt><dd className="text-sm font-semibold tabular-nums">{formatPeso(thisCents)}</dd></div>
        <div>
          <dt className="text-muted-foreground">{leftCents < 0 ? "Over the plan" : "Left on the plan"}</dt>
          <dd className={cn("text-sm font-semibold tabular-nums", leftCents < 0 && "text-danger")}>{formatPeso(Math.abs(leftCents))}</dd>
        </div>
      </dl>
      {plan.waitingCents > 0 ? (
        <p className="text-xs text-muted-foreground">{formatPeso(plan.waitingCents)} more on this line is waiting for the CEO.</p>
      ) : null}
      {footer ? <div className="text-xs text-muted-foreground">{footer}</div> : null}
    </section>
  );
}
