"use client";

import { useState } from "react";
import {
  cancelPurchaseOrderAction, closeOrderShortAction, reviewPurchaseOrderAction,
} from "@/actions/purchasing";
import { Button } from "@/components/ui/button";
import { ReasonDialog } from "@/components/app/ReasonDialog";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useRunAction } from "@/components/app/useRunAction";
import { useConfirm } from "@/components/app/useConfirm";
import { formatPesoValue, formatQuantity } from "@/lib/money";
import {
  APPROVAL_REASON_LABELS, deliveredQuantity, orderActionsFor, orderStatusMeta, type PurchaseViewer,
} from "@/features/purchasing/utils/purchaseStatus";
import { OrderDialog } from "@/features/purchasing/components/OrderDialog";
import { DeliveryDialog } from "@/features/purchasing/components/DeliveryDialog";
import { OrderProgress, seesPayments } from "@/features/purchasing/components/OrderProgress";
import type { OrderWithDeliveries, RequestWithOrders } from "@/types/app";

type OpenDialog = null | "returnPrice" | "cancel" | "revise" | "delivery" | "closeShort";

export function OrderRow({
  order, request, viewer, dense = false,
}: {
  order: OrderWithDeliveries;
  request: RequestWithOrders;
  viewer: PurchaseViewer;
  /** Inside a Request history row: one white card, one header line, compact delivery/payment/documents. */
  dense?: boolean;
}) {
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const { pending, run, isRunning } = useRunAction();
  const { confirm, confirmDialog } = useConfirm();
  const actions = orderActionsFor(order, viewer);
  const target = { id: order.id, version: order.version };
  const close = (open: boolean) => !open && setDialog(null);
  const status = orderStatusMeta(order, seesPayments(viewer));
  const delivered = deliveredQuantity(order);

  async function approvePrice() {
    const ok = await confirm({
      title: `Approve the price for order #${order.order_no}?`,
      description: `${formatQuantity(order.quantity)} ${request.unit} at ${formatPesoValue(order.unit_price)} = ${formatPesoValue(order.total_price)}`,
      confirmLabel: `Approve ${formatPesoValue(order.total_price)}`,
    });
    if (!ok) return;
    run(() => reviewPurchaseOrderAction({ ...target, decision: "approve" }), { success: "Price approved. The purchaser can upload the PO.", key: "approve" });
  }

  return (
    <div className={`grid gap-2 rounded-md border p-3 ${dense ? "bg-card" : "bg-muted/30"} ${order.status === "cancelled" ? "opacity-60" : ""}`}>
      {dense ? (
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="min-w-0 text-sm">
            <span className="font-semibold">Order #{order.order_no}</span>
            <span className="text-muted-foreground"> · {order.supplier_name} · quote {order.quotation_ref}</span>
          </p>
          <p className="flex items-center gap-2 text-sm tabular-nums">
            <span className="text-muted-foreground">{formatQuantity(order.quantity)} {request.unit} × {formatPesoValue(order.unit_price)} =</span>
            <span className="font-semibold">{formatPesoValue(order.total_price)}</span>
            {["approved", "issued", "settled"].includes(order.status) ? null : <StatusBadge label={status.label} tone={status.tone} />}
          </p>
        </div>
      ) : (
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="text-sm">
          <p className="font-medium">
            Order #{order.order_no} · {formatQuantity(order.quantity)} {request.unit} × {formatPesoValue(order.unit_price)} ={" "}
            <span className="tabular-nums">{formatPesoValue(order.total_price)}</span>
          </p>
          <p className="text-xs text-muted-foreground">
            {order.supplier_name} · quote {order.quotation_ref}
          </p>
        </div>
        <StatusBadge label={status.label} tone={status.tone} />
      </div>
      )}
      {order.status === "price_pending" && order.approval_reasons.length ? (
        <p className="text-xs text-warning">Needs approval: {order.approval_reasons.map((reason) => APPROVAL_REASON_LABELS[reason] ?? reason).join("; ")}.</p>
      ) : null}
      {order.status === "approved" && !order.ceo_approved_at ? (
        <p className="text-xs text-muted-foreground">Within the approved balance and price — no CEO approval needed.</p>
      ) : null}
      {order.return_reason && order.status === "price_returned" ? <p className="text-xs text-danger">Returned: {order.return_reason}</p> : null}
      {order.notes ? <p className="text-xs">{order.notes}</p> : null}
      {order.status !== "cancelled" ? <OrderProgress order={order} request={request} viewer={viewer} dense={dense} /> : null}
      {order.cancel_reason ? <p className="text-xs text-muted-foreground">Cancelled: {order.cancel_reason}</p> : null}

      <div className="flex flex-wrap gap-2">
        {actions.includes("approvePrice") ? <Button size="sm" onClick={approvePrice} loading={isRunning("approve")} disabled={pending}>Approve price</Button> : null}
        {actions.includes("returnPrice") ? <Button size="sm" variant="outline" onClick={() => setDialog("returnPrice")}>Return price</Button> : null}
        {actions.includes("revise") ? <Button size="sm" variant="outline" onClick={() => setDialog("revise")}>Revise</Button> : null}
        {actions.includes("recordDelivery") ? <Button size="sm" onClick={() => setDialog("delivery")}>Record delivery</Button> : null}
        {actions.includes("closeShort") ? <Button size="sm" variant="ghost" onClick={() => setDialog("closeShort")}>Rest won&apos;t arrive</Button> : null}
        {actions.includes("cancel") ? <Button size="sm" variant="ghost" onClick={() => setDialog("cancel")}>Cancel order</Button> : null}
      </div>

      <ReasonDialog open={dialog === "returnPrice"} onOpenChange={close} title="Return price" requireReason pending={isRunning("dialog")}
        description="The purchaser can get a better quote and revise the order." confirmLabel="Return"
        onConfirm={(reason) => run(() => reviewPurchaseOrderAction({ ...target, decision: "return", reason }), { success: "Price returned.", key: "dialog" })} />
      <ReasonDialog open={dialog === "cancel"} onOpenChange={close} title={`Cancel order #${order.order_no}`} requireReason destructive
        pending={isRunning("dialog")} description="The quantity goes back to the request's open balance." confirmLabel="Cancel order"
        onConfirm={(reason) => run(() => cancelPurchaseOrderAction({ ...target, reason }), { success: "Order cancelled.", key: "dialog" })} />
      <ReasonDialog open={dialog === "closeShort"} onOpenChange={close} title="The rest will not arrive" requireReason pending={isRunning("dialog")}
        description={`${formatQuantity(delivered)} of ${formatQuantity(order.quantity)} ${request.unit} arrived. Deliveries close. The full order amount stays as cost and stays owed to the supplier until the CEO changes the order.`}
        confirmLabel="Close order"
        onConfirm={(reason) => run(() => closeOrderShortAction({ ...target, reason }), { success: "Order closed.", key: "dialog" })} />
      {dialog === "revise" ? <OrderDialog open onOpenChange={close} request={request} order={order} /> : null}
      {dialog === "delivery" ? <DeliveryDialog open onOpenChange={close} order={order} unit={request.unit} itemName={request.item_name} /> : null}
      {confirmDialog}
    </div>
  );
}
