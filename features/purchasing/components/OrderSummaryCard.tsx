"use client";

import { useState } from "react";
import { FileText } from "lucide-react";
import { toast } from "sonner";
import { cancelPurchaseOrderAction, getReceiptUrlAction } from "@/actions/purchasing";
import { Button } from "@/components/ui/button";
import { ReasonDialog } from "@/components/app/ReasonDialog";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useRunAction } from "@/components/app/useRunAction";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatPesoValue, formatQuantity } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  APPROVAL_REASON_LABELS, CONDITION_LABELS, ORDER_STATUS, deliveredQuantity, orderActionsFor, outstandingOnOrder,
  type PurchaseViewer,
} from "@/features/purchasing/utils/purchaseStatus";
import { OrderDialog } from "@/features/purchasing/components/OrderDialog";
import type { OrderWithDeliveries, RequestWithOrders } from "@/types/app";

const day = (value: string | null) => (value ? formatDateTime(value).split(" ")[0].slice(0, 5) : "");

type Step = { label: string; detail: string; state: "done" | "partial" | "todo" };

function orderSteps(order: OrderWithDeliveries, unit: string): Step[] {
  const delivered = deliveredQuantity(order);
  const paidOrLater = ["paid", "received"].includes(order.status);
  const priceOk = order.ceo_approved_at || ["ready_to_pay", "paid", "received"].includes(order.status);
  const priceDetail = order.ceo_approved_at
    ? `CEO ${day(order.ceo_approved_at)}`
    : priceOk ? "No CEO needed" : order.status === "price_returned" ? "Returned" : "With CEO";
  return [
    { label: "Quoted", detail: day(order.created_at), state: "done" },
    { label: "Price OK", detail: priceDetail, state: priceOk ? "done" : "todo" },
    { label: "Paid", detail: order.paid_at ? day(order.paid_at) : "—", state: paidOrLater ? "done" : "todo" },
    {
      label: "Delivered",
      detail: `${formatQuantity(delivered)} of ${formatQuantity(order.quantity)}${delivered === 0 ? ` ${unit}` : ""}`,
      state: order.status === "received" ? "done" : delivered > 0 ? "partial" : "todo",
    },
  ];
}

/** One order on a request: price, the four steps, deliveries, receipt and the purchaser's small actions. */
export function OrderSummaryCard({
  order, request, viewer,
}: {
  order: OrderWithDeliveries;
  request: RequestWithOrders;
  viewer: PurchaseViewer;
}) {
  const [dialog, setDialog] = useState<null | "revise" | "cancel">(null);
  const { pending, run } = useRunAction();
  const actions = orderActionsFor(order, viewer);
  const cancelled = order.status === "cancelled";
  const outstanding = outstandingOnOrder(order);
  const statusLabel = order.status === "paid" && outstanding > 0
    ? `Paid · ${formatQuantity(outstanding)} to arrive`
    : ORDER_STATUS[order.status].label;

  async function openReceipt() {
    const result = await getReceiptUrlAction(order.id);
    if (!result.ok) toast.error(result.error);
    else window.open(result.data, "_blank", "noopener");
  }

  return (
    <div className={cn("grid gap-3 rounded-lg border bg-card p-3", cancelled && "opacity-60")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm">
          <span className="font-semibold">Order #{order.order_no}</span>
          <span className="text-muted-foreground"> · {formatQuantity(order.quantity)} {request.unit}</span>
        </p>
        <StatusBadge label={statusLabel} tone={ORDER_STATUS[order.status].tone} />
      </div>
      <p className="text-sm text-muted-foreground">
        {order.supplier_name} · Quote {order.quotation_ref} · {formatPesoValue(order.unit_price)} × {formatQuantity(order.quantity)} ={" "}
        <strong className="text-foreground tabular-nums">{formatPesoValue(order.total_price)}</strong>
      </p>

      {!cancelled ? (
        <ol className="grid grid-cols-4 gap-2" aria-label="Order steps">
          {orderSteps(order, request.unit).map((step) => (
            <li key={step.label} className="grid gap-1">
              <span aria-hidden className={cn("h-1 rounded-full", {
                "bg-primary": step.state === "done",
                "bg-chart-2": step.state === "partial",
                "bg-border": step.state === "todo",
              })} />
              <span className={cn("text-xs font-semibold", step.state === "todo" && "text-muted-foreground")}>
                {step.label}
                <span className="sr-only">{step.state === "done" ? " (done)" : step.state === "partial" ? " (in progress)" : " (not yet)"}</span>
              </span>
              <span className="text-xs text-muted-foreground">{step.detail}</span>
            </li>
          ))}
        </ol>
      ) : null}

      {order.status === "price_pending" && order.approval_reasons.length ? (
        <p className="text-xs text-warning">
          With the CEO because the {order.approval_reasons.map((reason) => APPROVAL_REASON_LABELS[reason] ?? reason).join("; ")}.
        </p>
      ) : null}
      {order.status === "price_returned" && order.return_reason ? <p className="text-xs text-danger">CEO: {order.return_reason}</p> : null}
      {order.closed_short ? <p className="text-xs text-warning">Closed short: {order.close_reason}</p> : null}
      {order.cancel_reason ? <p className="text-xs text-muted-foreground">Cancelled: {order.cancel_reason}</p> : null}
      {order.notes ? <p className="text-xs">{order.notes}</p> : null}

      {order.deliveries.length ? (
        <div className="grid gap-1 text-sm">
          <p className="text-xs text-muted-foreground">Deliveries recorded by the site engineer</p>
          <ul className="grid gap-0.5">
            {order.deliveries.map((delivery) => (
              <li key={delivery.id} className="flex justify-between gap-3">
                <span className="tabular-nums">{formatDate(delivery.delivery_date)} · {formatQuantity(delivery.quantity)} {request.unit}</span>
                <span className={delivery.condition === "good" ? "text-success" : "text-danger"}>{CONDITION_LABELS[delivery.condition]}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {order.receipt_path || actions.includes("revise") || actions.includes("cancel") ? (
        <div className="flex flex-wrap items-center gap-1">
          {order.receipt_path ? (
            <Button size="sm" variant="link" className="px-0" onClick={openReceipt}>
              <FileText aria-hidden /> Receipt {order.receipt_file_name ?? ""}
            </Button>
          ) : null}
          <span className="flex-1" />
          {actions.includes("revise") && order.status !== "price_returned" ? (
            <Button size="sm" variant="ghost" onClick={() => setDialog("revise")}>Change price</Button>
          ) : null}
          {actions.includes("cancel") ? <Button size="sm" variant="ghost" onClick={() => setDialog("cancel")}>Cancel order</Button> : null}
        </div>
      ) : null}

      <ReasonDialog open={dialog === "cancel"} onOpenChange={(open) => !open && setDialog(null)} title={`Cancel order #${order.order_no}`}
        requireReason destructive pending={pending} description="The quantity goes back to the request's open balance." confirmLabel="Cancel order"
        onConfirm={(reason) => run(() => cancelPurchaseOrderAction({ id: order.id, version: order.version, reason }), { success: "Order cancelled." })} />
      {dialog === "revise" ? <OrderDialog open onOpenChange={(open) => !open && setDialog(null)} request={request} order={order} /> : null}
    </div>
  );
}
