"use client";

import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState, Stat } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { formatDate } from "@/lib/dates";
import { formatPeso } from "@/lib/money";
import { cn } from "@/lib/utils";
import { ListPagination, ListToolbar, NoMatches, useListView } from "@/components/app/ListControls";
import { SectionPanel, SectionTabs, useSectionTabs } from "@/components/app/SectionTabs";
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

/** Same tabs as the site engineer home (D-094, D-105): estimates first, Your move one tap away. */
const SECTIONS = ["estimates", "move"] as const;

/** Estimator home (D-071): counts, then tabs: the estimate cards, or "Your move" grouped by what to do. */
export function EstimatorHome({ data }: { data: EstimatorHomeData }) {
  const tabs = useSectionTabs(SECTIONS, "estimates");
  const moveCount = data.moves.reduce((sum, group) => sum + group.cards.length, 0);
  // Your move: one list (grouped headings kept), 8 per page, searchable (D-089).
  const moves = useListView(data.moves.flatMap((group) => group.cards.map((card) => ({ stage: group.stage, card }))), {
    search: ({ card }) => `${card.name} ${card.client ?? ""} ${card.location}`, pageSize: 5,
  });
  const cards = useListView(data.cards, {
    search: (card) => `${card.name} ${card.client ?? ""} ${card.location}`,
    filters: { stage: { label: "Stage", allLabel: "All stages", value: (card) => card.stage,
      labels: Object.fromEntries(Object.entries(STAGE).map(([key, meta]) => [key, meta.label])), order: Object.keys(STAGE) } },
    pageSize: 6,
  });
  return (
    <div className="grid gap-6">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Returned" emphasis={data.counts.returned > 0}
          value={<span className={data.counts.returned ? "text-danger" : ""}>{data.counts.returned}</span>}
          hint={data.counts.returned ? "The CEO asked for changes" : "Nothing returned"} />
        <Stat label="To finish or start" value={data.counts.toDo} emphasis={data.counts.toDo > 0} hint="Drafts and new projects" />
        <Stat label="With the CEO" value={data.counts.withCeo} hint="Waiting for approval" />
        <Stat label="Approved" value={data.counts.approved} hint="Contract price set" />
      </div>

      <SectionTabs label="My work" tabs={tabs} items={[
        { key: "estimates", label: "Your estimates", short: "Estimates", count: data.cards.length },
        { key: "move", label: "Your move", count: moveCount, attention: true },
      ]} />

      <SectionPanel tabs={tabs}>
      {tabs.section === "move" ? <section aria-labelledby="move-heading" className="rounded-xl border bg-card shadow-xs">
        <h2 id="move-heading" className="flex items-center gap-2 border-b px-4 py-3 text-lg font-semibold text-brand-deep">
          Your move <span className="text-sm font-normal text-muted-foreground tabular-nums">{moveCount}</span>
        </h2>
        {moveCount === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nothing needs you right now. Estimates with the CEO are under Your estimates.</p>
        ) : (
          <>
            {moveCount > 5 ? <ListToolbar view={moves} placeholder="Project or client" className="border-b px-4 py-3" /> : null}
            {moves.pages.pageItems.map(({ stage, card }, index, list) => (
              <div key={card.id}>
                {index === 0 || list[index - 1].stage !== stage ? (
                  <p className="border-b bg-muted/40 px-4 py-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    {GROUP_TITLE[stage]}
                  </p>
                ) : null}
                <ul className="divide-y border-b last:border-b-0"><MoveRow card={card} /></ul>
              </div>
            ))}
            <div className="px-3"><ListPagination view={moves} label="estimates" /></div>
          </>
        )}
      </section> : null}

      {tabs.section === "estimates" ? <section aria-label="Your estimates" className="grid gap-3">
        {data.cards.length === 0 ? (
          <EmptyState title="No projects assigned to you yet.">The CEO assigns you when a project is created.</EmptyState>
        ) : (
          <>
            <ListToolbar view={cards} placeholder="Project, client or location" />
            {cards.visible.length === 0 ? <NoMatches view={cards} /> : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {cards.pages.pageItems.map((card) => <EstimateCard key={card.id} card={card} />)}
              </div>
            )}
            <ListPagination view={cards} label="estimates" />
          </>
        )}
      </section> : null}
      </SectionPanel>
    </div>
  );
}

function MoveRow({ card }: { card: EstimatorCard }) {
  return (
    <li data-row-card className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{card.name}</p>
        <p className="text-sm text-muted-foreground">
          {card.stage === "returned" && card.returnReason ? <>CEO: “{card.returnReason}”</> : (
            <>
              {[card.location, card.client].filter(Boolean).join(" · ")}
              {card.estimateCents !== null ? ` · Contract price ${formatPeso(card.estimateCents)}` : ""}
            </>
          )}
        </p>
      </div>
      <Link data-row-link href={card.href} className={cn(buttonVariants({ variant: card.stage === "returned" ? "default" : "outline", className: "h-10 w-full sm:w-auto" }), ctaClass(card.stage))}>
        {STAGE[card.stage].action}
      </Link>
    </li>
  );
}

function EstimateCard({ card }: { card: EstimatorCard }) {
  const stage = STAGE[card.stage];
  const share = card.estimateCents !== null && card.budgetCents > 0 ? Math.round((card.estimateCents / card.budgetCents) * 100) : null;
  return (
    <article data-row-card className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate font-semibold">{card.name}</h3>
          <p className="truncate text-sm text-muted-foreground">{[card.location, card.client].filter(Boolean).join(" · ")}</p>
        </div>
        <StatusBadge label={stage.label} tone={stage.tone} />
      </div>

      {/* Phones (D-117): contract price, a warning only when above the ceiling, then the one button. */}
      <p className="flex items-baseline justify-between gap-2 text-sm sm:hidden">
        <span className="text-muted-foreground">Contract price</span>
        <span className={cn("font-semibold tabular-nums", share !== null && share > 100 && "text-danger")}>{card.estimateCents === null ? "—" : formatPeso(card.estimateCents)}</span>
      </p>
      {share !== null && share > 100 ? <p className="text-xs font-semibold text-danger sm:hidden">{share}% of the budget ceiling — above it</p> : null}
      <ol className="grid grid-cols-3 gap-2 max-sm:hidden" aria-label="Estimate steps">
        {STEPS.map((step, index) => (
          <li key={step} className="grid gap-1">
            <span aria-hidden className={cn("h-1 rounded-full", index <= stage.step && card.stage !== "not_started" ? "bg-primary" : "bg-border")} />
            <span className={cn("text-xs", index === stage.step && card.stage !== "not_started" ? "font-semibold" : "text-muted-foreground")}>{step}</span>
          </li>
        ))}
      </ol>

      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm max-sm:hidden">
        <dt className="text-muted-foreground">Budget ceiling</dt>
        <dd className="text-right font-medium tabular-nums">{formatPeso(card.budgetCents)}</dd>
        <dt className="text-muted-foreground">Contract price</dt>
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
        <div className="grid gap-1 max-sm:hidden">
          <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-border">
            <span className={cn("block h-full rounded-full", share > 100 ? "bg-danger" : "bg-primary")} style={{ width: `${Math.min(100, share)}%` }} />
          </span>
          <span className={cn("text-xs", share > 100 ? "text-danger" : "text-muted-foreground")}>
            {share > 100 ? `${share}% of the budget ceiling — above it` : `${share}% of the budget ceiling`}
          </span>
        </div>
      ) : null}

      <Link data-row-link href={card.href} className={cn(buttonVariants({ variant: "outline", className: "mt-auto h-11 w-full sm:h-9" }), ctaClass(card.stage))}>{stage.action}</Link>
    </article>
  );
}
