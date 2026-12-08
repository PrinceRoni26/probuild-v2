import { formatPeso } from "@/lib/money";
import { estimateMoney } from "@/features/estimates/utils/quotation";
import { buildCostSummary } from "@/features/costs/utils/costSummary";
import { scopeRows } from "@/features/costs/utils/scopeSummary";
import { CostsByScope } from "@/features/costs/components/CostsByScope";
import type { ProjectWorkspace } from "@/features/projects/server/getProjectWorkspace";

export function CostsTab({ workspace }: { workspace: ProjectWorkspace }) {
  const summary = buildCostSummary(workspace.project, workspace.approvedEstimate, workspace.purchases, workspace.expenses);
  const seesExpenses = workspace.viewer.role === "ceo" || workspace.viewer.role === "accounting";
  const base = summary.baselineCents || summary.ceilingCents;
  const leftUnder = base - summary.actualCents - summary.committedCents;
  const free = leftUnder - summary.pendingCents;
  const share = (cents: number) => (base > 0 ? (cents / base) * 100 : 0);
  const rows = scopeRows(summary.lines);
  const used = summary.actualCents + summary.committedCents + summary.pendingCents;
  // Contract price and margin (D-082). The cost budget is the approved estimate's direct cost;
  // spending above it comes out of the margin (CP + OCM − discount).
  const money = workspace.approvedEstimate
    ? estimateMoney(workspace.approvedEstimate, { mode: workspace.project.vat_mode, rate: Number(workspace.project.vat_rate) })
    : null;
  const overrun = Math.max(0, summary.actualCents + summary.committedCents - summary.baselineCents);
  const marginLeft = money ? money.marginCents - overrun : null;

  const parts = [
    { key: "actual", label: "Actual — PO issued, paid or approved", cents: summary.actualCents, note: `${Math.round(share(summary.actualCents))}% of the cost budget`, swatch: "bg-primary" },
    { key: "committed", label: "Committed — approved, no PO yet", cents: summary.committedCents, note: `${Math.round(share(summary.committedCents))}%`, swatch: "bg-chart-2" },
    { key: "pending", label: "Pending — waiting for approval", cents: summary.pendingCents, note: `${Math.round(share(summary.pendingCents))}% (estimated)`, swatch: "bg-primary/30" },
    { key: "free", label: "Free", cents: free, note: "after pending", swatch: "bg-border" },
  ];

  return (
    <div className="grid gap-4">
      <section aria-labelledby="stands-heading" className="grid gap-4 rounded-xl border bg-card p-4 shadow-xs">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="stands-heading" className="text-lg font-semibold text-brand-deep">Where the cost budget stands</h2>
            <p className="text-sm text-muted-foreground">
              {summary.baselineCents ? `Cost budget ${formatPeso(summary.baselineCents)} (materials, labor, equipment) · ` : "No approved estimate yet · "}budget ceiling {formatPeso(summary.ceilingCents)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-sm text-muted-foreground">Left in the {summary.baselineCents ? "cost budget" : "ceiling"}</p>
            <p className={`font-heading text-2xl font-bold tabular-nums sm:text-3xl ${leftUnder < 0 ? "text-danger" : "text-success"}`}>{formatPeso(leftUnder)}</p>
          </div>
        </div>
        <div aria-hidden className="flex h-4 overflow-hidden rounded-md bg-border">
          {parts.slice(0, 3).map((part) => <span key={part.key} className={part.swatch} style={{ width: `${Math.min(100, share(part.cents))}%` }} />)}
        </div>
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {parts.map((part) => (
            <div key={part.key}>
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><span aria-hidden className={`size-2.5 rounded-sm ${part.swatch}`} />{part.label}</dt>
              <dd className={`text-lg font-semibold tabular-nums ${part.cents < 0 ? "text-danger" : ""}`}>{formatPeso(part.cents)}</dd>
              <dd className="text-xs text-muted-foreground">{part.note}</dd>
            </div>
          ))}
        </dl>
      </section>

      {money && marginLeft !== null ? (
        <section aria-label="Contract price and margin" className="grid gap-3 rounded-xl border bg-card p-4 shadow-xs sm:grid-cols-3">
          <div>
            <p className="text-xs text-muted-foreground">Contract price</p>
            <p className="text-lg font-semibold tabular-nums">{formatPeso(money.contractCents)}</p>
            <p className="text-xs text-muted-foreground">What the client pays</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Planned margin</p>
            <p className="text-lg font-semibold tabular-nums">{formatPeso(money.marginCents)}</p>
            <p className="text-xs text-muted-foreground">{money.labels} less discount · {money.marginPct}%</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Margin left</p>
            <p className={`text-lg font-semibold tabular-nums ${marginLeft < money.marginCents ? (marginLeft < 0 ? "text-danger" : "text-warning") : "text-success"}`}>
              {formatPeso(marginLeft)}
            </p>
            <p className="text-xs text-muted-foreground">
              {overrun > 0 ? `${formatPeso(overrun)} spent above the cost budget came out of the margin` : "Nothing spent above the cost budget yet"}
            </p>
          </div>
        </section>
      ) : null}

      <CostsByScope rows={rows} totals={{ planned: summary.baselineCents, used, left: summary.baselineCents - used }} />
      <p className="text-xs text-muted-foreground">
        {seesExpenses
          ? "An order counts in full once its PO is uploaded or a payment is made, paid or not, delivered or not. Labor, subcontractor and other site costs count once the CEO approves Accounting's expense; expenses waiting for the CEO show as pending."
          : "An order counts in full once its PO is uploaded or a payment is made. Labor and subcontract lines show their planned amounts only."}
      </p>
    </div>
  );
}
