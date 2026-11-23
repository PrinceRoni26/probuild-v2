"use client";

import { Info } from "lucide-react";
import { StatusBadge } from "@/components/app/StatusBadge";
import { formatDate } from "@/lib/dates";
import { formatQuantity } from "@/lib/money";
import { cn } from "@/lib/utils";
import { STAGE_META, type BoardItem } from "@/features/purchasing/utils/purchaserBoard";
import type { PurchaseViewer } from "@/features/purchasing/utils/purchaseStatus";
import { QuantityBar } from "@/features/purchasing/components/QuantityBar";
import { OrderSummaryCard } from "@/features/purchasing/components/OrderSummaryCard";
import { NextStepButton } from "@/features/purchasing/components/NextStepButton";

/** Full picture of one request for the purchaser, ending in the one next step. */
export function PurchaseRequestDetail({ item, viewer, framed = true }: { item: BoardItem; viewer: PurchaseViewer; framed?: boolean }) {
  const { request, quantities: q } = item;
  const canAct = viewer.role === "purchaser" && request.purchaser_id === viewer.userId && ["active", "on_hold"].includes(viewer.projectStatus);

  return (
    <section aria-label={`Request #${request.request_no}`} className={cn("grid", framed && "rounded-xl border bg-card shadow-xs")}>
      <header className="grid gap-2 border-b p-4">
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs text-muted-foreground">Request #{request.request_no} · {item.projectName}</p>
          <StatusBadge label={item.stageLabel} tone={STAGE_META[item.stage].tone} />
        </div>
        <h2 className="text-xl font-semibold text-brand-deep">{request.item_name}</h2>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span>
            Needed by <strong className="text-foreground">{formatDate(request.needed_by)}</strong>
            {item.due ? <span className={item.due.late ? "font-semibold text-danger" : ""}> · {item.due.text}</span> : null}
          </span>
          <span>Priority <strong className="text-foreground">{item.priorityLabel}</strong></span>
        </p>
        <p className="text-sm text-muted-foreground">Requested by {item.requestedByName}</p>
        {request.above_estimate ? <p className="text-sm text-danger">Above estimate: {request.above_estimate_reason}</p> : null}
        {request.notes ? <p className="text-sm">Note: {request.notes}</p> : null}
      </header>

      <div className="grid gap-3 border-b p-4">
        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Quantity</h3>
        <QuantityBar segments={item.segments} className="h-2.5" />
        <dl className="grid grid-cols-4 gap-2 text-sm">
          {[
            ["Approved", `${formatQuantity(q.approved)} ${request.unit}`],
            ["Ordered", formatQuantity(q.ordered)],
            ["Received", formatQuantity(q.received)],
            ["Left to order", request.status === "approved" ? formatQuantity(q.balance) : "—"],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="grid gap-3 border-b p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Orders on this request</h3>
          <span className="text-xs text-muted-foreground">{request.orders.length} {request.orders.length === 1 ? "order" : "orders"}</span>
        </div>
        {request.orders.length === 0 ? (
          <p className="text-sm text-muted-foreground">No orders yet.</p>
        ) : (
          [...request.orders].reverse().map((order) => <OrderSummaryCard key={order.id} order={order} request={request} viewer={viewer} />)
        )}
      </div>

      {item.primaryLabel && canAct ? (
        <div className="grid gap-2 p-4">
          <NextStepButton item={item} />
          {item.ruleHint ? (
            <p className="flex gap-2 text-xs text-muted-foreground">
              <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" /> {item.ruleHint}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="p-4 text-sm text-muted-foreground">{item.whereText}.</p>
      )}
    </section>
  );
}
