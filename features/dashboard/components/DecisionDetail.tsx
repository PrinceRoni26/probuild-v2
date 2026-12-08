import { StatusBadge } from "@/components/app/StatusBadge";
import Link from "next/link";
import { RequestPhotosButton } from "@/features/purchasing/components/RequestPhotosButton";
import { cn } from "@/lib/utils";
import { formatPeso } from "@/lib/money";
import type { DecisionItem } from "@/features/dashboard/utils/decisions";
import { BudgetImpactBar } from "@/features/dashboard/components/BudgetImpactBar";
import { DecisionActions } from "@/features/dashboard/components/DecisionActions";
import { ProofPreview } from "@/features/dashboard/components/ProofPreview";
import { LaborDecisionPanel } from "@/features/dashboard/components/LaborDecisionPanel";

function PriceBars({ item }: { item: DecisionItem }) {
  const max = Math.max(...(item.prices ?? []).map((bar) => bar.cents), 1);
  return (
    <div className="grid gap-3">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Unit price</h3>
      {item.prices!.map((bar, index) => (
        <div key={bar.label} className="grid gap-1">
          <p className="flex justify-between text-sm">
            <span className={bar.highlight ? "font-medium" : "text-muted-foreground"}>{bar.label}</span>
            <span className="font-semibold tabular-nums">{formatPeso(bar.cents)}</span>
          </p>
          <div aria-hidden className="h-1.5 rounded-full bg-border">
            <div
              className={cn("h-full rounded-full", bar.highlight ? "bg-primary" : index === 0 ? "bg-chart-2" : "bg-primary/30")}
              style={{ width: `${(bar.cents / max) * 100}%` }}
            />
          </div>
        </div>
      ))}
      {item.priceDelta ? <p className="text-xs font-medium text-danger">{item.priceDelta}</p> : null}
    </div>
  );
}

/** Desktop right-hand panel (and phone sheet): why it needs the CEO, the numbers, then approve/return. */
export function DecisionDetail({ item, framed = true }: { item: DecisionItem; framed?: boolean }) {
  return (
    <section aria-label={item.title} className={cn("grid divide-y", framed && "rounded-xl border bg-card shadow-xs")}>
      <header className={cn("grid gap-2 p-4", !framed && "pr-14")}>
        <p className="text-xs text-muted-foreground">{item.kindLabel} · {item.projectName}</p>
        <h2 className="text-xl font-semibold text-brand-deep">{item.title}</h2>
        {item.priority ? <div><StatusBadge label={item.priority.label} tone={item.priority.tone} /></div> : null}
        <p className={cn("rounded-md px-3 py-2 text-sm", item.flag.tone === "danger" ? "bg-danger-soft text-danger" : "bg-info-soft text-info")}>
          <strong>Why this needs you:</strong> {item.why}
        </p>
        {item.site ? (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-dashed px-3 py-2 text-sm">
            <span>{item.site.name} · <a href={`tel:${item.site.phone}`} className="text-primary underline underline-offset-4">{item.site.phone}</a></span>
            <RequestPhotosButton requestId={item.site.requestId} count={item.site.photoCount} />
          </div>
        ) : null}
      </header>

      {item.prices ? <div className="p-4"><PriceBars item={item} /></div> : null}
      {item.labor ? <LaborDecisionPanel labor={item.labor} /> : null}
      {item.proof ? <div className="p-4"><ProofPreview key={item.proof.expenseId} proof={item.proof} /></div> : null}

      <dl className="grid grid-cols-2 gap-3 p-4 text-sm">
        {(item.labor ? item.facts.filter((fact) => !["Category", "Amount", "Date paid"].includes(fact.label)) : item.facts).map((fact) => (
          <div key={fact.label}>
            <dt className="text-xs text-muted-foreground">{fact.label}</dt>
            <dd className="font-semibold tabular-nums">{fact.value}</dd>
          </div>
        ))}
        {item.notes.map((note) => <p key={note} className="col-span-2 text-sm">{note}</p>)}
      </dl>

      {item.budget ? <div className="p-4"><BudgetImpactBar budget={item.budget} /></div> : null}

      <div className="grid gap-3 p-4">
        <DecisionActions item={item} layout="panel" />
        {item.target ? <Link href={item.openHref} className="text-sm text-primary underline underline-offset-4">{item.openLabel}</Link> : null}
      </div>
    </section>
  );
}
