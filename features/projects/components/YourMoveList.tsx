"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { ListPagination, ListToolbar, useListView } from "@/components/app/ListControls";
import type { Move } from "@/features/projects/utils/engineerHome";
import { DeliveryDialog } from "@/features/purchasing/components/DeliveryDialog";

/** Group headings, in this order, like the estimator's "Your move" (D-071, D-093). */
const GROUPS = [
  { key: "returned", title: "Returned to you · fix and resend" },
  { key: "delivery", title: "Deliveries to record" },
  { key: "progress", title: "Progress updates to post" },
  { key: "estimate", title: "Estimates" },
] as const;
const groupOf = (move: Move) => (move.kind === "delivery" ? "delivery" : move.icon);

/** Things only the site engineer can do: one plain row each, one button, grouped, 5 a page. */
export function YourMoveList({ moves }: { moves: Move[] }) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const open = moves.find((move) => move.key === openKey);
  const ordered = GROUPS.flatMap((group) => moves.filter((move) => groupOf(move) === group.key));
  const view = useListView(ordered, {
    search: (move) => `${move.title} ${move.sub}`,
    filters: { kind: { label: "Show", allLabel: "Everything", value: groupOf,
      labels: Object.fromEntries(GROUPS.map((group) => [group.key, group.title.split(" · ")[0]])), order: GROUPS.map((group) => group.key) } },
    pageSize: 5,
  });

  return (
    <section aria-labelledby="move-heading" className="rounded-xl border bg-card shadow-xs">
      <h2 id="move-heading" className="flex items-center gap-2 border-b px-4 py-3 text-lg font-semibold text-brand-deep">
        Your move <span className="text-sm font-normal text-muted-foreground tabular-nums">{moves.length}</span>
      </h2>
      {moves.length > 5 ? <ListToolbar view={view} placeholder="Item or project" className="border-b px-4 py-3" /> : null}
      {moves.length === 0 ? <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nothing needs you right now.</p> : (
        view.pages.pageItems.map((move, index, list) => {
          const group = groupOf(move);
          return (
            <div key={move.key}>
              {index === 0 || groupOf(list[index - 1]) !== group ? (
                <p className="border-b bg-muted/40 px-4 py-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  {GROUPS.find((entry) => entry.key === group)?.title}
                </p>
              ) : null}
              <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3 last:border-b-0 sm:flex-nowrap">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{move.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {move.sub}
                    {move.late ? <span className="font-medium text-danger"> · {move.late}</span> : null}
                  </p>
                </div>
                {move.kind === "delivery" ? (
                  <Button className="h-11 w-full sm:h-10 sm:w-auto" onClick={() => setOpenKey(move.key)}>Record delivery</Button>
                ) : (
                  <Link href={move.href} className={buttonVariants({ variant: move.icon === "returned" ? "default" : "outline", className: "h-11 w-full sm:h-10 sm:w-auto" })}>
                    {move.label}
                  </Link>
                )}
              </div>
            </div>
          );
        })
      )}
      <div className="px-3"><ListPagination view={view} label="tasks" /></div>
      {open && open.kind === "delivery" ? (
        <DeliveryDialog open onOpenChange={(next) => !next && setOpenKey(null)} order={open.order} unit={open.request.unit}
          itemName={open.request.item_name} projectName={open.projectName} neededBy={open.request.needed_by} />
      ) : null}
    </section>
  );
}
