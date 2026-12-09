"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Stat } from "@/components/app/PageHeader";
import { AttentionCount, StatusBadge } from "@/components/app/StatusBadge";
import { formatPeso, formatPesoValue } from "@/lib/money";
import type { thingsToDo } from "@/features/accounting/utils/thingsToDo";
import { expenseWhat, manilaDate, monthLabel, shortDate, shortPeriod } from "@/features/accounting/utils/display";
import { rowTitle } from "@/features/accounting/utils/unpaid";
import type { ExpenseWithAllocations } from "@/types/app";
import { KindTag } from "@/features/accounting/components/KindTag";
import { useAccountingDialogs } from "@/features/accounting/components/AccountingDialogs";
import { ArrowRight } from "lucide-react";
import { Pagination, usePagination } from "@/components/app/Pagination";
import { StatStrip } from "@/components/app/StatStrip";
import { SectionPanel, SectionTabs, useSectionTabs } from "@/components/app/SectionTabs";

type Data = ReturnType<typeof thingsToDo>;

/** D-097: one tab per list instead of four stacked panels. */
const SECTIONS = ["returned", "payments", "labor", "waiting"] as const;

function Panel({ title, count, aside, children }: { title: string; count: number; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="rounded-xl border bg-card shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-brand-deep">
          {title} <AttentionCount count={count} label={`${count} to do`} />
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => <p className="px-4 py-5 text-sm text-muted-foreground">{children}</p>;

/** Accounting's landing page (image 4): fix what the CEO returned, pay suppliers on time, keep labor up to date. */
export function ThingsToDo({ data, projectNames, today }: { data: Data; projectNames: Record<string, string>; today: string }) {
  const { openExpense, openPayment } = useAccountingDialogs();
  const where = (expense: ExpenseWithAllocations) => (expense.project_id ? projectNames[expense.project_id] ?? "Project" : "Overhead");
  const { tiles } = data;

  // Each list shows 5 a page, so the page fits on one screen (D-089).
  const returnedPages = usePagination(data.returned, { pageSize: 5 });
  const paymentsDuePages = usePagination(data.paymentsDue, { pageSize: 5 });
  const laborPages = usePagination(data.labor, { pageSize: 5 });
  const waitingPages = usePagination(data.waiting, { pageSize: 5 });
  const laborCount = data.labor.filter((entry) => entry.gap.kind !== "returned").length;
  // Open on the first list that needs something; with nothing to do, on Returned.
  const first = data.returned.length ? "returned" : data.paymentsDue.length ? "payments" : laborCount ? "labor" : "returned";
  const tabs = useSectionTabs(SECTIONS, first);
  return (
    <div className="grid gap-4">
      {/* Phones: one compact strip instead of four cards (D-115). */}
      <StatStrip columns={2} items={[
        { label: "Returned by CEO", value: tiles.returnedCount, accent: tiles.returnedCount > 0 },
        { label: "PO payments due", value: formatPeso(tiles.dueCents), accent: tiles.dueCents > 0 },
        { label: "Waiting for CEO", value: tiles.waitingCount },
        { label: "Approved this month", value: formatPeso(tiles.approvedMonthCents) },
      ]} />
      <div className="hidden grid-cols-2 gap-3 sm:grid lg:grid-cols-4">
        <Stat label="Returned by CEO" value={tiles.returnedCount} emphasis={tiles.returnedCount > 0}
          hint={tiles.returnedCount ? <span className="text-danger">Fix and resubmit</span> : "Nothing returned"} />
        <Stat label="PO payments due in 7 days" value={formatPeso(tiles.dueCents)} emphasis={tiles.dueCents > 0}
          hint={tiles.overdueCents ? <span className="text-danger">{formatPeso(tiles.overdueCents)} already overdue</span> : "Nothing overdue"} />
        <Stat label="Waiting for CEO" value={tiles.waitingCount} hint={`${formatPeso(tiles.waitingCents)} in expenses`} />
        <Stat label="Approved this month" value={formatPeso(tiles.approvedMonthCents)} hint={`${monthLabel(today.slice(0, 7)).split(" ")[0]}, all projects`} />
      </div>

      <SectionTabs label="Things to do" tabs={tabs} items={[
        { key: "returned", label: "Returned by CEO", short: "Returned", count: data.returned.length, attention: true },
        { key: "payments", label: "Supplier payments", short: "Payments", count: data.paymentsDue.length, attention: true },
        { key: "labor", label: "Labor to enter", short: "Labor", count: laborCount, attention: true },
        { key: "waiting", label: "Waiting for CEO", short: "Waiting", count: data.waiting.length },
      ]} />

      <SectionPanel tabs={tabs}>
          {tabs.section === "returned" ? <Panel title="Returned by the CEO" count={data.returned.length}>
            {data.returned.length === 0 ? <Empty>Nothing returned. Good.</Empty> : (
              <><ul className="divide-y">
                {returnedPages.pageItems.map((expense) => (
                  <li key={expense.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center sm:gap-4">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 font-medium">
                        <KindTag category={expense.category} /> {where(expense)} · {expenseWhat(expense).toLowerCase()}
                      </p>
                      <p className="text-sm text-danger">CEO: “{expense.return_reason}”</p>
                    </div>
                    <span className="font-semibold tabular-nums">{formatPesoValue(expense.amount)}</span>
                    <Button className="h-11 w-full sm:h-9 sm:w-auto" onClick={() => openExpense({ expense })}>Fix and resubmit</Button>
                  </li>
                ))}
              </ul>
              <div className="px-3"><Pagination {...returnedPages} label="items" /></div></>
            )}
          </Panel> : null}

          {tabs.section === "payments" ? <Panel title="Supplier payments due" count={data.paymentsDue.length}
            aside={<Link href="/accounting/unpaid-pos" className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-sm font-medium text-primary transition-colors hover:bg-muted">All unpaid POs <ArrowRight className="size-4" aria-hidden /></Link>}>
            {data.paymentsDue.length === 0 ? <Empty>No supplier payment is overdue or due in the next 7 days.</Empty> : (
              <><ul className="divide-y">
                {paymentsDuePages.pageItems.map((row) => (
                  <li key={row.order.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:items-center sm:gap-4">
                    <div className="min-w-0">
                      <p className="font-medium">{rowTitle(row)} · {row.order.supplier_name}</p>
                      <p className="text-sm text-muted-foreground">
                        {projectNames[row.projectId] ?? "Project"} · terms: {row.termsText}
                        {row.owedForDeliveredCents > 0 && row.owedForDeliveredCents === row.unpaidCents ? " · all delivered" : ""}
                      </p>
                    </div>
                    {/* Phones: status and amount on one line, then one full-width button (D-115). */}
                    <div className="flex items-center justify-between gap-2 sm:contents">
                      <StatusBadge label={row.due.label} tone={row.due.tone} />
                      <span className="font-semibold tabular-nums">{formatPeso(row.unpaidCents)}</span>
                    </div>
                    <Button className="h-11 w-full sm:h-9 sm:w-auto" onClick={() => openPayment(row)}>Record payment</Button>
                  </li>
                ))}
              </ul>
              <div className="px-3"><Pagination {...paymentsDuePages} label="items" /></div></>
            )}
          </Panel> : null}

          {tabs.section === "labor" ? <Panel title="Labor not entered yet" count={laborCount}>
            {data.labor.length === 0 ? <Empty>Labor is up to date on every active project.</Empty> : (
              <><ul className="divide-y">
                {laborPages.pageItems.map(({ project, gap }) => (
                  <li key={project.id} className="grid gap-2 px-4 py-3 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
                    <div className="min-w-0">
                      <p className="font-medium">
                        {project.name}{gap.kind === "none_yet" ? "" : ` · week ${shortDate(gap.from)} – ${shortDate(gap.to)}`}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {gap.kind === "none_yet" ? "Active project · no labor entered yet"
                          : gap.kind === "missing" ? `Active project · last labor entry was week ${shortPeriod({ period_start: gap.last.from, period_end: gap.last.to })}`
                            : "Returned by the CEO above — fixing it clears this too"}
                      </p>
                    </div>
                    {gap.kind === "returned" ? <span className="text-sm text-muted-foreground">See returned</span> : (
                      <Button variant="outline" className="h-11 w-full sm:h-9 sm:w-auto" onClick={() => openExpense({ projectId: project.id, category: "labor" })}>
                        {gap.kind === "none_yet" ? "Add first labor entry" : "Add labor"}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
              <div className="px-3"><Pagination {...laborPages} label="items" /></div></>
            )}
          </Panel> : null}

        {tabs.section === "waiting" ? <Panel title="Waiting for the CEO" count={0} aside={<span className="text-sm text-muted-foreground">{data.waiting.length}</span>}>
          {data.waiting.length === 0 ? <Empty>Nothing waiting.</Empty> : (
            <><ul className="divide-y">
              {waitingPages.pageItems.map((expense) => (
                <li key={expense.id} className="grid gap-0.5 px-4 py-3">
                  <p className="flex justify-between gap-3 font-medium">
                    <span className="min-w-0">{expense.project_id ? `${where(expense)}` : "Overhead"} · {expenseWhat(expense)}</span>
                    <span className="shrink-0 whitespace-nowrap tabular-nums">{formatPesoValue(expense.amount)}</span>
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {[expense.category === "labor" && expense.worker_count ? `${expense.worker_count} workers` : null,
                      `sent ${shortDate(manilaDate(expense.submitted_at))}`].filter(Boolean).join(" · ")}
                  </p>
                </li>
              ))}
            </ul>
              <div className="px-3"><Pagination {...waitingPages} label="items" /></div></>
          )}
        </Panel> : null}
      </SectionPanel>
    </div>
  );
}
