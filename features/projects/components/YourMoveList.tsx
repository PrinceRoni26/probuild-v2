"use client";

import { useState } from "react";
import Link from "next/link";
import { ChartLine, FileSpreadsheet, Truck, Undo2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { AttentionCount } from "@/components/app/StatusBadge";
import { cn } from "@/lib/utils";
import type { Move } from "@/features/projects/utils/engineerHome";
import { DeliveryDialog } from "@/features/purchasing/components/DeliveryDialog";

const ICONS = {
  delivery: { Icon: Truck, className: "bg-brand-soft text-primary" },
  returned: { Icon: Undo2, className: "bg-danger-soft text-danger" },
  progress: { Icon: ChartLine, className: "bg-muted text-foreground" },
  estimate: { Icon: FileSpreadsheet, className: "bg-brand-soft text-primary" },
};

/** Things only the engineer can do, each with one button. */
export function YourMoveList({ moves }: { moves: Move[] }) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const open = moves.find((move) => move.key === openKey);

  return (
    <section aria-labelledby="move-heading" className={cn("rounded-xl border bg-card shadow-xs", moves.length && "border-attention/70 ring-1 ring-attention/30")}>
      <h2 id="move-heading" className="flex items-center gap-2 border-b px-4 py-3 text-lg font-semibold text-brand-deep">
        Your move <AttentionCount count={moves.length} />
      </h2>
      {moves.length === 0 ? <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nothing needs you right now.</p> : (
        <ul className="divide-y">
          {moves.map((move) => {
            const { Icon, className } = ICONS[move.kind === "delivery" ? "delivery" : move.icon];
            return (
              <li key={move.key} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap">
                <span aria-hidden className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", className)}><Icon className="size-5" /></span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{move.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {move.sub}
                    {move.late ? <strong className="text-danger"> · {move.late}</strong> : null}
                  </p>
                </div>
                {move.kind === "delivery" ? (
                  <Button className="h-11 w-full sm:w-auto" onClick={() => setOpenKey(move.key)}>Record delivery</Button>
                ) : (
                  <Link href={move.href} className={buttonVariants({ variant: "outline", className: "h-11 w-full border-primary text-primary hover:bg-brand-soft hover:text-primary sm:w-auto" })}>
                    {move.label}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {open && open.kind === "delivery" ? (
        <DeliveryDialog open onOpenChange={(next) => !next && setOpenKey(null)} order={open.order} unit={open.request.unit}
          itemName={open.request.item_name} projectName={open.projectName} neededBy={open.request.needed_by} />
      ) : null}
    </section>
  );
}
