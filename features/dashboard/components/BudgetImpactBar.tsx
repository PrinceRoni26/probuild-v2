import { formatPeso } from "@/lib/money";
import type { BudgetImpact } from "@/features/dashboard/utils/decisions";

/** Project money if this is approved: spent + committed, plus this decision, against the estimate. */
export function BudgetImpactBar({ budget }: { budget: BudgetImpact }) {
  const base = budget.baselineCents || 1;
  const usedPct = Math.min(100, (budget.usedCents / base) * 100);
  const thisPct = Math.min(100 - usedPct, (budget.thisCents / base) * 100);
  const after = Math.round(((budget.usedCents + budget.thisCents) / base) * 100);
  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Project budget if approved</h3>
        <span className={`text-sm font-semibold tabular-nums ${after > 100 ? "text-danger" : ""}`}>{after}% used</span>
      </div>
      <div aria-hidden className="flex h-2 overflow-hidden rounded-full bg-border">
        <span className="bg-brand-deep" style={{ width: `${usedPct}%` }} />
        <span className="bg-attention" style={{ width: `${Math.max(thisPct, thisPct > 0 ? 0.8 : 0)}%` }} />
      </div>
      <ul className="grid gap-0.5 text-xs text-muted-foreground">
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-sm bg-brand-deep" /> Spent and committed
          <span className="ml-auto text-foreground tabular-nums">{formatPeso(budget.usedCents)}</span>
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-sm bg-attention" /> This decision
          <span className="ml-auto text-foreground tabular-nums">{formatPeso(budget.thisCents)}</span>
        </li>
        <li>of {budget.baselineLabel} {formatPeso(budget.baselineCents)}</li>
      </ul>
    </div>
  );
}
