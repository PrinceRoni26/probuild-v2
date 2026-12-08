"use client";

import { useState } from "react";
import { cancelPurchaseOrderAction } from "@/actions/purchasing";
import { Button } from "@/components/ui/button";
import { ReasonDialog } from "@/components/app/ReasonDialog";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useRunAction } from "@/components/app/useRunAction";
import { formatDateTime } from "@/lib/dates";
import { formatPeso, formatPesoValue, formatQuantity } from "@/lib/money";
import { cn } from "@/lib/utils";
import { Check } from "lucide-react";
import {
  APPROVAL_REASON_LABELS, deliveredQuantity, isDeliveryDone, orderActionsFor, orderMoney, orderStatusMeta,
  type PurchaseViewer,
} from "@/features/purchasing/utils/purchaseStatus";
import { OrderDialog } from "@/features/purchasing/components/OrderDialog";
import { OrderProgress, seesPayments } from "@/features/purchasing/components/OrderProgress";
import type { OrderWithDeliveries, RequestWithOrders } from "@/types/app";

const day = (value: string | null) => (value ? formatDateTime(value).split(" ")[0].slice(0, 5) : "");

type Step = { label: string; detail: string; state: "done" | "partial" | "todo" };

/** How this order moves: price → PO → deliveries and payments side by side → settled. */
function orderSteps(order: OrderWithDeliveries, showMoney: boolean): Step[] {
  const delivered = deliveredQuantity(order);
  const priceOk = Boolean(order.ceo_approved_at) || ["approved", "issued", "settled"].includes(order.status);
  const priceDetail = order.ceo_approved_at
    ? `CEO · ${day(order.ceo_approved_at)}`
    : priceOk ? "No CEO needed" : order.status === "price_returned" ? "Returned" : "Waiting for CEO";
  const money = orderMoney(order);
  const issued = order.status === "issued" || order.status === "settled";
  const steps: Step[] = [
    { label: "Price approved", detail: priceDetail, state: priceOk ? "done" : "todo" },
    {
      label: "PO issued",
      detail: order.po_issued_at ? `Purchaser · ${day(order.po_issued_at)}` : issued ? "No PO (paid directly)" : "Not yet",
      state: issued ? "done" : "todo",
    },
    {
      label: "Deliveries",
      detail: `${formatQuantity(delivered)} of ${formatQuantity(order.quantity)} received`,
      state: isDeliveryDone(order) ? "done" : delivered > 0 ? "partial" : "todo",
    },
  ];
  if (showMoney) {
    steps.push({
      label: "Payments",
      detail: `${formatPeso(money.paidCents).replace(/\.00$/, "")} of ${formatPeso(money.totalCents).replace(/\.00$/, "")} paid`,
      state: money.unpaidCents === 0 ? "done" : money.paidCents > 0 ? "partial" : "todo",
    });
  }
  steps.push({ label: "Settled", detail: order.status === "settled" ? "Done" : "Not yet", state: order.status === "settled" ? "done" : "todo" });
  return steps;
}

/** One order on a request: price, how it moves, delivery and payment, documents and the purchaser's small actions. */
export function OrderSummaryCard({
  order, request, viewer, compact = false,
}: {
  order: OrderWithDeliveries;
  request: RequestWithOrders;
  viewer: PurchaseViewer;
  /** Purchaser's side panel (D-104): no step checklist; the status badge already says where it is. */
  compact?: boolean;
}) {
  const [dialog, setDialog] = useState<null | "revise" | "cancel">(null);
  const { pending, run } = useRunAction();
  const actions = orderActionsFor(order, viewer);
  const cancelled = order.status === "cancelled";
  const status = orderStatusMeta(order, seesPayments(viewer));
  const steps = orderSteps(order, seesPayments(viewer));

  return (
    <div className={cn("grid gap-3 rounded-lg border bg-card p-3", cancelled && "opacity-60")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm">
          <span className="font-semibold">Order #{order.order_no}</span>
          <span className="text-muted-foreground"> · {formatQuantity(order.quantity)} {request.unit}</span>
        </p>
        <StatusBadge label={status.label} tone={status.tone} />
      </div>
      <div className="flex items-end justify-between gap-3 rounded-md bg-muted/60 px-3 py-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{order.supplier_name}</p>
          <p className="text-xs text-muted-foreground">
            {order.quotation_ref ? <>Quote {order.quotation_ref}<br /></> : null}
            <span className="tabular-nums">{formatPesoValue(order.unit_price)} × {formatQuantity(order.quantity)} {request.unit}</span>
          </p>
        </div>
        <p className="shrink-0 text-right">
          <span className="block text-xs text-muted-foreground">Total</span>
          <strong className="text-base tabular-nums">{formatPesoValue(order.total_price)}</strong>
        </p>
      </div>

      {!cancelled && !compact ? (
        <ol className="grid divide-y rounded-md border text-sm" aria-label="How this order moves">
          {steps.map((step) => (
            <li key={step.label} className="flex items-center gap-3 px-3 py-2">
              <span aria-hidden className={cn("grid size-5 shrink-0 place-items-center rounded-full border", {
                "border-primary bg-primary text-primary-foreground": step.state === "done",
                "border-chart-2 bg-chart-2/15": step.state === "partial",
                "border-border bg-muted": step.state === "todo",
              })}>
                {step.state === "done" ? <Check className="size-3" strokeWidth={3} /> : step.state === "partial" ? <span className="size-2 rounded-full bg-chart-2" /> : null}
              </span>
              <span className={cn("min-w-0 flex-1 font-medium", step.state === "todo" && "text-muted-foreground")}>
                {step.label}
                <span className="sr-only">{step.state === "done" ? " (done)" : step.state === "partial" ? " (in progress)" : " (not yet)"}</span>
              </span>
              <span className="shrink-0 text-right text-muted-foreground tabular-nums">{step.detail}</span>
            </li>
          ))}
        </ol>
      ) : null}

      {order.status === "price_pending" && order.approval_reasons.length ? (
        <p className="rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
          Waiting for the CEO: {order.approval_reasons.map((reason) => APPROVAL_REASON_LABELS[reason] ?? reason).join(", and ")}.
        </p>
      ) : null}
      {order.status === "price_returned" && order.return_reason ? <p className="text-xs text-danger">CEO: {order.return_reason}</p> : null}
      {order.cancel_reason ? <p className="text-xs text-muted-foreground">Cancelled: {order.cancel_reason}</p> : null}
      {order.notes ? <p className="text-xs">{order.notes}</p> : null}

      {!cancelled ? <OrderProgress order={order} request={request} viewer={viewer} compact={compact} /> : null}

      {actions.includes("revise") || actions.includes("cancel") ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {actions.includes("revise") && order.status !== "price_returned" ? (
            <Button size="sm" variant="outline" onClick={() => setDialog("revise")}>Change price</Button>
          ) : null}
          {actions.includes("cancel") ? <Button size="sm" variant="destructive" onClick={() => setDialog("cancel")}>Cancel order</Button> : null}
        </div>
      ) : null}

      <ReasonDialog open={dialog === "cancel"} onOpenChange={(open) => !open && setDialog(null)} title={`Cancel order #${order.order_no}`}
        requireReason destructive pending={pending} description="The quantity goes back to the request's open balance." confirmLabel="Cancel order"
        onConfirm={(reason) => run(() => cancelPurchaseOrderAction({ id: order.id, version: order.version, reason }), { success: "Order cancelled." })} />
      {dialog === "revise" ? <OrderDialog open onOpenChange={(open) => !open && setDialog(null)} request={request} order={order} /> : null}
    </div>
  );
}
