import { Notice } from "@/components/app/PageHeader";
import { formatPeso } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { EstimateMoney } from "@/features/estimates/utils/quotation";

/**
 * The CEO's view of an estimate in three named numbers (D-082): contract price (what the client
 * pays), cost budget (what the project may spend; cost tracking uses it) and margin.
 */
export function QuotationSummary({
  money, vatLabel, ceilingCents,
}: {
  money: EstimateMoney;
  vatLabel: string;
  /** Budget ceiling = maximum contract price (D-082). */
  ceilingCents?: number;
}) {
  const overCeiling = ceilingCents !== undefined && ceilingCents > 0 && money.contractCents > ceilingCents;
  return (
    <section aria-label="Estimate totals" className="grid gap-2">
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Contract price" value={money.contractCents} note={`What the client pays · ${vatLabel}`} strong />
        <Tile label="Cost budget" value={money.costBudgetCents} note="Materials, labor, equipment · used for cost tracking" />
        <Tile label={`${money.labels}`} value={money.indirectCents}
          note={money.discountCents ? `Less discount ${formatPeso(money.discountCents)}` : "Overhead and profit on top of the cost"} />
        <Tile label="Margin" value={money.marginCents} note={`${money.marginPct}% of the contract price`} tone={money.marginCents < 0 ? "danger" : "success"} />
      </dl>
      {overCeiling ? (
        <Notice tone="warning">The contract price is above the budget ceiling of {formatPeso(ceilingCents!)}.</Notice>
      ) : null}
    </section>
  );
}

function Tile({ label, value, note, strong, tone }: { label: string; value: number; note: string; strong?: boolean; tone?: "success" | "danger" }) {
  return (
    <div className={cn("rounded-xl border bg-card px-4 py-3 shadow-xs", strong && "border-primary/40 bg-brand-soft")}>
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className={cn("text-xl font-semibold tabular-nums", tone === "success" && "text-success", tone === "danger" && "text-danger")}>{formatPeso(value)}</dd>
      <dd className="text-xs text-muted-foreground">{note}</dd>
    </div>
  );
}
