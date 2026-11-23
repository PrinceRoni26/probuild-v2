import Link from "next/link";
import { StatusBadge } from "@/components/app/StatusBadge";
import { EmptyState } from "@/components/app/PageHeader";
import { cn } from "@/lib/utils";
import { PROJECT_STATUS } from "@/features/projects/utils/projectStatus";
import type { EstimateCard, SiteCard, WaitingItem, buildEngineerHome } from "@/features/projects/utils/engineerHome";
import { YourMoveList } from "@/features/projects/components/YourMoveList";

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
    <article className="grid content-start gap-3 rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Link href={`/projects/${card.id}`} className="text-lg font-semibold text-primary underline underline-offset-4">{card.name}</Link>
          <p className="text-sm text-muted-foreground">{card.location} · You: {card.role}</p>
        </div>
        <StatusBadge {...PROJECT_STATUS[card.status]} />
      </div>
      {card.kind === "site" ? (
        <>
          <div className="grid gap-1">
            <Bar label="Progress" value={card.progress} className="bg-chart-2" />
            <Bar label="Spent" value={card.spent} className={card.spent !== null && card.progress !== null && card.spent - card.progress >= 5 ? "bg-danger" : "bg-brand-deep"} />
          </div>
          <dl className="grid grid-cols-3 gap-2 text-sm">
            <div><dt className="text-muted-foreground">Open purchases</dt><dd className="font-semibold tabular-nums">{card.openPurchases}</dd></div>
            <div><dt className="text-muted-foreground">To record</dt><dd className={cn("font-semibold tabular-nums", card.toRecord && "text-warning")}>{card.toRecord}</dd></div>
            <div><dt className="text-muted-foreground">Ends</dt><dd className="font-semibold tabular-nums">{card.ends}</dd></div>
          </dl>
        </>
      ) : (
        <>
          <ol className="grid grid-cols-3 gap-2" aria-label="Estimate steps">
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
    </article>
  );
}

function WaitingList({ items }: { items: WaitingItem[] }) {
  return (
    <section aria-labelledby="waiting-heading" className="rounded-xl border bg-card shadow-xs">
      <h2 id="waiting-heading" className="flex items-center justify-between border-b px-4 py-3 text-lg font-semibold text-brand-deep">
        Waiting on others <span className="text-sm font-normal text-muted-foreground tabular-nums">{items.length}</span>
      </h2>
      {items.length === 0 ? <p className="px-4 py-6 text-sm text-muted-foreground">Nothing is waiting on the CEO or purchaser.</p> : (
        <ul className="divide-y">
          {items.slice(0, 8).map((item) => (
            <li key={item.key} className="grid gap-0.5 px-4 py-3">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold">{item.title}</p>
                <StatusBadge {...item.status} />
              </div>
              <p className="text-sm text-muted-foreground">{item.sub}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function EngineerHome({ data }: { data: ReturnType<typeof buildEngineerHome> }) {
  return (
    <>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <YourMoveList moves={data.moves} />
        <WaitingList items={data.waiting} />
      </div>
      <section aria-labelledby="assigned-heading" className="grid gap-3">
        <h2 id="assigned-heading" className="text-lg font-semibold text-brand-deep">Assigned to you</h2>
        {data.cards.length === 0 ? <EmptyState title="No projects assigned to you yet.">The CEO assigns estimate and site engineers.</EmptyState> : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.cards.map((card) => <ProjectCard key={card.id} card={card} />)}
          </div>
        )}
      </section>
    </>
  );
}
