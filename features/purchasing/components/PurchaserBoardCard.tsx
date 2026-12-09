"use client";

import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/app/StatusBadge";
import { formatQuantity } from "@/lib/money";
import { STAGE_META, type BoardItem } from "@/features/purchasing/utils/purchaserBoard";
import { QuantityBar } from "@/features/purchasing/components/QuantityBar";
import { NextStepButton } from "@/features/purchasing/components/NextStepButton";

/** Mobile/tablet card: status, progress, one line of context, one button. */
export function PurchaserBoardCard({ item, canAct, onOpen }: { item: BoardItem; canAct: boolean; onOpen: () => void }) {
  const { request } = item;
  const yourMove = STAGE_META[item.stage].tab === "mine";
  return (
    <article className="grid gap-3 rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-xs text-muted-foreground">{item.projectName}</p>
          <h3 className="text-lg font-semibold leading-snug">{request.item_name}</h3>
        </div>
        <StatusBadge label={item.stageLabel} tone={STAGE_META[item.stage].tone} />
      </div>
      {/* Phones show a compact card (D-114): the bar and quantities are under "See details"; a late request still says so. */}
      {item.due?.late ? <p className="text-sm font-semibold text-danger sm:hidden">{item.due.text}</p> : null}
      <div className="max-sm:hidden"><QuantityBar segments={item.segments} /></div>
      <p className="flex items-baseline justify-between gap-2 text-sm max-sm:hidden">
        <span>
          <strong className="tabular-nums">{formatQuantity(item.quantities.received)}</strong> of {formatQuantity(item.quantities.approved)} {request.unit} received
        </span>
        {item.due?.late ? <span className="shrink-0 font-semibold text-danger">{item.due.text}</span> : null}
      </p>
      {yourMove && canAct && item.primaryLabel ? <NextStepButton item={item} /> : null}
      <Button variant={yourMove && canAct ? "link" : "outline"} className={yourMove && canAct ? "h-auto justify-self-start px-0" : "h-11 w-full"} onClick={onOpen}>
        See details<span className="sr-only"> for request #{request.request_no}</span>
      </Button>
    </article>
  );
}
