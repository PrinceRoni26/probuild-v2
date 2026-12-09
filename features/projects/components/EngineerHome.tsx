"use client";

import Link from "next/link";
import { StatusBadge } from "@/components/app/StatusBadge";
import { SectionPanel, SectionTabs, useSectionTabs } from "@/components/app/SectionTabs";
import { EmptyState } from "@/components/app/PageHeader";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Stat } from "@/components/app/PageHeader";
import { PROJECT_STATUS } from "@/features/projects/utils/projectStatus";
import type { EstimateCard, SiteCard, WaitingItem, buildEngineerHome } from "@/features/projects/utils/engineerHome";
import { YourMoveList } from "@/features/projects/components/YourMoveList";
import { ListPagination, ListToolbar, NoMatches, useListView } from "@/components/app/ListControls";

const STEPS = ["Draft", "With CEO", "Approved"];

function Bar({ label, value, className }: { label: string; value: number | null; className: string }) {
  return (
    <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_2.75rem] items-center gap-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span aria-hidden className="h-2 overflow-hidden rounded-full bg-border">
        {value !== null ? <span className={cn("block h-full rounded-full", className)} style={{ width: `${Math.min(100, value)}%` }} /> : null}
      </span>
      <span className="text-right font-semibold tabular-nums">{value === null ? "—" : `${value}%`}</span>
    </div>
  );
}

function ProjectCard({ card }: { card: SiteCard | EstimateCard }) {
  return (
    <article data-row-card className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate font-semibold">{card.name}</h3>
          <p className="truncate text-sm text-muted-foreground">{card.location} · Assigned to you</p>
        </div>
        <StatusBadge {...PROJECT_STATUS[card.status]} />
      </div>
      {card.kind === "site" ? (
        <>
          {/* Phones: one summary line instead of the bars and figures (D-117). */}
          <p className="text-sm sm:hidden">
            <span className="font-semibold tabular-nums">{card.progress === null ? "No progress yet" : `${card.progress}% done`}</span>
            {card.toRecord ? <span className="font-semibold text-warning"> · {card.toRecord} to record</span> : null}
          </p>
          <div className="grid gap-1 max-sm:hidden">
            <Bar label="Progress" value={card.progress} className="bg-chart-2" />
            <Bar label="Spent" value={card.spent} className={card.spent !== null && card.progress !== null && card.spent - card.progress >= 5 ? "bg-danger" : "bg-primary"} />
          </div>
          {/* Short one-line labels, values on a shared bottom line, so the three columns stay level. */}
          <dl className="grid grid-cols-3 gap-2 text-sm max-sm:hidden">
            {([["Purchases", card.openPurchases, "Open purchase requests"], ["To record", card.toRecord, "Deliveries to record"], ["Ends", card.ends, "End date"]] as const).map(([label, value, full]) => (
              <div key={label} className="flex flex-col justify-between gap-0.5" title={full}>
                <dt className="truncate text-muted-foreground">{label}</dt>
                <dd className="font-semibold whitespace-nowrap tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <>
          <ol className="grid grid-cols-3 gap-2 max-sm:hidden" aria-label="Estimate steps">
            {STEPS.map((step, index) => (
              <li key={step} className="grid gap-1">
                <span aria-hidden className={cn("h-1 rounded-full", index <= card.step ? "bg-primary" : "bg-border")} />
                <span className={cn("text-xs", index <= card.step ? "font-semibold" : "text-muted-foreground")}>
                  {step}{index === card.step ? <span className="sr-only"> (current)</span> : null}
                </span>
              </li>
            ))}
          </ol>
          <p className="text-sm text-muted-foreground">{card.text}</p>
        </>
      )}
      <Link data-row-link href={`/projects/${card.id}`} className={buttonVariants({ variant: "outline", className: "mt-auto h-11 w-full sm:h-10" })}>Open project</Link>
    </article>
  );
}

function WaitingList({ items }: { items: WaitingItem[] }) {
  const view = useListView(items, { search: (item) => `${item.title} ${item.sub}`, pageSize: 5 });
  return (
    <section aria-labelledby="waiting-heading" className="rounded-xl border bg-card shadow-xs">
      <h2 id="waiting-heading" className="flex items-center gap-2 border-b px-4 py-3 text-lg font-semibold text-brand-deep">
        Waiting on others <span className="text-sm font-normal text-muted-foreground tabular-nums">{items.length}</span>
      </h2>
      {items.length > 5 ? <ListToolbar view={view} placeholder="Item or project" className="border-b px-4 py-3" /> : null}
      {items.length === 0 ? <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nothing is waiting on the CEO or purchaser.</p> : (
        <ul className="divide-y">
          {view.pages.pageItems.map((item) => (
            <li key={item.key} className="grid gap-0.5 px-4 py-3">
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 font-semibold">{item.title}</p>
                <StatusBadge {...item.status} />
              </div>
              <p className="text-sm text-muted-foreground">{item.sub}</p>
            </li>
          ))}
        </ul>
      )}
      <div className="px-3"><ListPagination view={view} label="items" /></div>
    </section>
  );
}

/** D-094: the home is split into tabs so the project cards are one tap away instead of below two long lists. */
const SECTIONS = ["projects", "move", "waiting"] as const;

export function EngineerHome({ data }: { data: ReturnType<typeof buildEngineerHome> }) {
  const tabs = useSectionTabs(SECTIONS, "projects");
  const { section } = tabs;
  const cards = useListView(data.cards, {
    search: (card) => `${card.name} ${card.location}`,
    filters: {
      status: { label: "Status", allLabel: "All statuses", value: (card) => card.status,
        labels: Object.fromEntries(Object.entries(PROJECT_STATUS).map(([key, meta]) => [key, meta.label])), order: Object.keys(PROJECT_STATUS) },
      role: { label: "My role", allLabel: "Any", value: (card) => card.role, labels: { "site engineer": "Site engineer", "estimate engineer": "Estimator" } },
    },
    pageSize: 6,
  });
  const deliveries = data.moves.filter((move) => move.kind === "delivery").length;
  const returned = data.moves.filter((move) => move.kind === "link" && move.icon === "returned").length;
  return (
    <div className="grid gap-6">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Deliveries to record" value={deliveries} emphasis={deliveries > 0} hint={deliveries ? "Record what arrived" : "Nothing arriving"} />
        <Stat label="Returned to you" value={<span className={returned ? "text-danger" : ""}>{returned}</span>} hint={returned ? "Fix and resend" : "Nothing returned"} />
        <Stat label="Waiting on others" value={data.waiting.length} hint="CEO or purchaser" />
        <Stat label="My projects" value={data.cards.length} hint="Assigned to you" />
      </div>
      <SectionTabs label="My work" tabs={tabs} items={[
        { key: "projects", label: "My projects", short: "Projects", count: data.cards.length },
        { key: "move", label: "Your move", count: data.moves.length, attention: true },
        { key: "waiting", label: "Waiting on others", short: "Waiting", count: data.waiting.length },
      ]} />
      <SectionPanel tabs={tabs}>
        {section === "move" ? <YourMoveList moves={data.moves} /> : null}
        {section === "waiting" ? <WaitingList items={data.waiting} /> : null}
        {section === "projects" ? (
          <section aria-label="Assigned to you" className="grid gap-3">
            {data.cards.length === 0 ? <EmptyState title="No projects assigned to you yet.">The CEO assigns estimate and site engineers.</EmptyState> : (
              <>
                <ListToolbar view={cards} placeholder="Project or location" />
                {cards.visible.length === 0 ? <NoMatches view={cards} /> : (
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {cards.pages.pageItems.map((card) => <ProjectCard key={card.id} card={card} />)}
                  </div>
                )}
                <ListPagination view={cards} label="projects" />
              </>
            )}
          </section>
        ) : null}
      </SectionPanel>
    </div>
  );
}
