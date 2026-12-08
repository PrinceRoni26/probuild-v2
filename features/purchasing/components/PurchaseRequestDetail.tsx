"use client";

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
          <p className="text-xs text-muted-foreground">{item.projectName}</p>
          <StatusBadge label={item.stageLabel} tone={STAGE_META[item.stage].tone} />
        </div>
        <h2 className="text-xl font-semibold text-brand-deep">{request.item_name}</h2>
        <p className="text-sm text-muted-foreground">
          Needed by <strong className="text-foreground">{formatDate(request.needed_by)}</strong>
          {item.due?.late ? <span className="font-semibold text-danger"> · {item.due.text}</span> : null}
          {request.priority === "high" || request.priority === "urgent" ? <> · <strong className="text-danger">{item.priorityLabel}</strong> priority</> : null}
        </p>
        {request.above_estimate ? <p className="text-sm text-danger">Above estimate: {request.above_estimate_reason}</p> : null}
        {request.notes ? <p className="text-sm">Note: {request.notes}</p> : null}
      </header>

      <div className="grid gap-3 border-b p-4">
        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Quantity</h3>
        <QuantityBar segments={item.segments} className="h-2.5" />
        <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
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
        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Orders</h3>
        {request.orders.length === 0 ? (
          <p className="text-sm text-muted-foreground">No orders yet.</p>
        ) : (
          [...request.orders].reverse().map((order) => <OrderSummaryCard key={order.id} order={order} request={request} viewer={viewer} compact />)
        )}
      </div>

      {item.primaryLabel && canAct ? (
        <div className="grid gap-2 p-4">
          <NextStepButton item={item} />
        </div>
      ) : (
        <p className="p-4 text-sm text-muted-foreground">{item.whereText}.</p>
      )}
    </section>
  );
}
