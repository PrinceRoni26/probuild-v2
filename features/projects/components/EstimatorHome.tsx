import Link from "next/link";
import { CircleAlert, FilePen, Send, CheckCircle2 } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { formatDate } from "@/lib/dates";
import { formatPeso } from "@/lib/money";
import { cn } from "@/lib/utils";
import { STAGE, type EstimatorCard, type EstimatorHomeData, type EstimatorStage } from "@/features/projects/utils/estimatorHome";

const GROUP_TITLE: Partial<Record<EstimatorStage, string>> = {
  returned: "Returned by the CEO · fix and resubmit",
  draft: "In progress · finish and submit",
  not_started: "Not started yet",
};
const STEPS = ["Draft", "With CEO", "Approved"];

/** "Continue estimate" / "Start estimate" are the page's main calls to action: light teal (D-073). */
const ctaClass = (stage: EstimatorStage) =>
  stage === "draft" || stage === "not_started"
    // Hover fills it with solid teal: the light-teal-on-light-teal hover was too faint to notice.
    ? "border-primary/40 bg-brand-soft font-semibold text-primary transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground"
    : "";

/** Estimator home (D-071): counts, "Your move" grouped by what to do, then one card per estimate. */
export function EstimatorHome({ data }: { data: EstimatorHomeData }) {
  const moveCount = data.moves.reduce((sum, group) => sum + group.cards.length, 0);
  return (
    <div className="grid gap-6">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile label="Returned" value={data.counts.returned} Icon={CircleAlert} tone={data.counts.returned ? "danger" : undefined} />
        <Tile label="To finish or start" value={data.counts.toDo} Icon={FilePen} tone={data.counts.toDo ? "attention" : undefined} />
        <Tile label="With the CEO" value={data.counts.withCeo} Icon={Send} />
        <Tile label="Approved" value={data.counts.approved} Icon={CheckCircle2} />
      </dl>

      <section aria-labelledby="move-heading" className="rounded-xl border bg-card shadow-xs">
        <h2 id="move-heading" className="flex items-center gap-2 border-b px-4 py-3 text-lg font-semibold text-brand-deep">
          Your move <span className="text-sm font-normal text-muted-foreground tabular-nums">{moveCount}</span>
        </h2>
        {moveCount === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nothing needs you right now. Estimates with the CEO are listed below.</p>
        ) : data.moves.map((group) => (
          <div key={group.stage}>
            <p className="border-b bg-muted/40 px-4 py-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {GROUP_TITLE[group.stage]} · {group.cards.length}
            </p>
            <ul className="divide-y">
              {group.cards.map((card) => <MoveRow key={card.id} card={card} />)}
            </ul>
          </div>
        ))}
      </section>

      <section aria-labelledby="estimates-heading" className="grid gap-3">
        <h2 id="estimates-heading" className="text-lg font-semibold text-brand-deep">Your estimates</h2>
        {data.cards.length === 0 ? (
          <EmptyState title="No projects assigned to you yet.">The CEO assigns you when a project is created.</EmptyState>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.cards.map((card) => <EstimateCard key={card.id} card={card} />)}
          </div>
        )}
      </section>
    </div>
  );
}

function Tile({ label, value, Icon, tone }: { label: string; value: number; Icon: typeof FilePen; tone?: "danger" | "attention" }) {
  return (
    <div className={cn("flex items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-xs",
      tone === "danger" && "border-danger/50", tone === "attention" && "border-attention/60")}>
      <span aria-hidden className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted",
        tone === "danger" && "bg-danger-soft text-danger", tone === "attention" && "bg-attention/15")}>
        <Icon className="size-4.5" />
      </span>
      <div>
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="text-xl leading-tight font-semibold tabular-nums">{value}</dd>
      </div>
    </div>
  );
}

function MoveRow({ card }: { card: EstimatorCard }) {
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{card.name}</p>
        <p className="text-sm text-muted-foreground">
          {card.stage === "returned" && card.returnReason ? <>CEO: “{card.returnReason}”</> : (
            <>
              {[card.location, card.client].filter(Boolean).join(" · ")}
              {card.estimateCents !== null ? ` · Draft ${formatPeso(card.estimateCents)}` : ""}
            </>
          )}
        </p>
      </div>
      <Link href={card.href} className={cn(buttonVariants({ variant: card.stage === "returned" ? "default" : "outline", className: "h-10 w-full sm:w-auto" }), ctaClass(card.stage))}>
        {STAGE[card.stage].action}
      </Link>
    </li>
  );
}

function EstimateCard({ card }: { card: EstimatorCard }) {
  const stage = STAGE[card.stage];
  const share = card.estimateCents !== null && card.budgetCents > 0 ? Math.round((card.estimateCents / card.budgetCents) * 100) : null;
  return (
    <article className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate font-semibold">{card.name}</h3>
          <p className="truncate text-sm text-muted-foreground">{[card.location, card.client].filter(Boolean).join(" · ")}</p>
        </div>
        <StatusBadge label={stage.label} tone={stage.tone} />
      </div>

      <ol className="grid grid-cols-3 gap-2" aria-label="Estimate steps">
        {STEPS.map((step, index) => (
          <li key={step} className="grid gap-1">
            <span aria-hidden className={cn("h-1 rounded-full", index <= stage.step && card.stage !== "not_started" ? "bg-primary" : "bg-border")} />
            <span className={cn("text-xs", index === stage.step && card.stage !== "not_started" ? "font-semibold" : "text-muted-foreground")}>{step}</span>
          </li>
        ))}
      </ol>

      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Budget ceiling</dt>
        <dd className="text-right font-medium tabular-nums">{formatPeso(card.budgetCents)}</dd>
        <dt className="text-muted-foreground">Estimate (direct)</dt>
        <dd className={cn("text-right font-medium tabular-nums", share !== null && share > 100 && "text-danger")}>
          {card.estimateCents === null ? "—" : formatPeso(card.estimateCents)}
        </dd>
        {card.date ? (
          <>
            <dt className="text-muted-foreground">{card.stage === "submitted" ? "Submitted" : "Last saved"}</dt>
            <dd className="text-right tabular-nums">{formatDate(card.date.slice(0, 10))}</dd>
          </>
        ) : null}
      </dl>
      {share !== null ? (
        <div className="grid gap-1">
          <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-border">
            <span className={cn("block h-full rounded-full", share > 100 ? "bg-danger" : "bg-brand-deep")} style={{ width: `${Math.min(100, share)}%` }} />
          </span>
          <span className={cn("text-xs", share > 100 ? "text-danger" : "text-muted-foreground")}>
            {share > 100 ? `${share}% of the budget ceiling — above it` : `${share}% of the budget ceiling`}
          </span>
        </div>
      ) : null}

      <Link href={card.href} className={cn(buttonVariants({ variant: "outline", className: "mt-auto w-full" }), ctaClass(card.stage))}>{stage.action}</Link>
    </article>
  );
}
