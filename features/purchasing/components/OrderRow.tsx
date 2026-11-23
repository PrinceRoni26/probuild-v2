"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  cancelPurchaseOrderAction, closeOrderShortAction, getReceiptUrlAction, reviewPurchaseOrderAction,
} from "@/actions/purchasing";
import { Button } from "@/components/ui/button";
import { ReasonDialog } from "@/components/app/ReasonDialog";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useRunAction } from "@/components/app/useRunAction";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatPesoValue, formatQuantity } from "@/lib/money";
import {
  APPROVAL_REASON_LABELS, CONDITION_LABELS, ORDER_STATUS, deliveredQuantity, orderActionsFor, type PurchaseViewer,
} from "@/features/purchasing/utils/purchaseStatus";
import { OrderDialog } from "@/features/purchasing/components/OrderDialog";
import { PaymentDialog } from "@/features/purchasing/components/PaymentDialog";
import { DeliveryDialog } from "@/features/purchasing/components/DeliveryDialog";
import type { OrderWithDeliveries, RequestWithOrders } from "@/types/app";

type OpenDialog = null | "returnPrice" | "cancel" | "revise" | "pay" | "delivery" | "closeShort";

export function OrderRow({
  order, request, viewer,
}: {
  order: OrderWithDeliveries;
  request: RequestWithOrders;
  viewer: PurchaseViewer;
}) {
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const { pending, run } = useRunAction();
  const actions = orderActionsFor(order, viewer);
  const target = { id: order.id, version: order.version };
  const close = (open: boolean) => !open && setDialog(null);
  const status = ORDER_STATUS[order.status];
  const delivered = deliveredQuantity(order);

  function approvePrice() {
    if (!window.confirm(`Approve order #${order.order_no}: ${formatQuantity(order.quantity)} ${request.unit} at ${formatPesoValue(order.unit_price)} = ${formatPesoValue(order.total_price)}?`)) return;
    run(() => reviewPurchaseOrderAction({ ...target, decision: "approve" }), { success: "Price approved. The purchaser can pay." });
  }

  async function openReceipt() {
    const result = await getReceiptUrlAction(order.id);
    if (!result.ok) toast.error(result.error);
    else window.open(result.data, "_blank", "noopener");
  }

  return (
    <div className={`grid gap-2 rounded-md border bg-muted/30 p-3 ${order.status === "cancelled" ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="text-sm">
          <p className="font-medium">
            Order #{order.order_no} · {formatQuantity(order.quantity)} {request.unit} × {formatPesoValue(order.unit_price)} ={" "}
            <span className="tabular-nums">{formatPesoValue(order.total_price)}</span>
          </p>
          <p className="text-xs text-muted-foreground">
            {order.supplier_name} · quote {order.quotation_ref}
            {order.paid_at ? ` · paid ${formatDateTime(order.paid_at)}${order.payment_ref ? ` (${order.payment_ref})` : ""}` : ""}
          </p>
        </div>
        <StatusBadge label={status.label} tone={status.tone} />
      </div>
      {order.status === "price_pending" && order.approval_reasons.length ? (
        <p className="text-xs text-warning">Needs approval: {order.approval_reasons.map((reason) => APPROVAL_REASON_LABELS[reason] ?? reason).join("; ")}.</p>
      ) : null}
      {order.status === "ready_to_pay" && !order.ceo_approved_at ? (
        <p className="text-xs text-muted-foreground">Within the approved balance and price — no CEO approval needed.</p>
      ) : null}
      {order.return_reason && order.status === "price_returned" ? <p className="text-xs text-danger">Returned: {order.return_reason}</p> : null}
      {order.notes ? <p className="text-xs">{order.notes}</p> : null}
      {order.deliveries.length ? (
        <ul className="grid gap-0.5 text-xs">
          {order.deliveries.map((delivery) => (
            <li key={delivery.id}>
              Delivered {formatDate(delivery.delivery_date)}: {formatQuantity(delivery.quantity)} {request.unit} · {CONDITION_LABELS[delivery.condition]}
              {delivery.notes ? ` — ${delivery.notes}` : ""}
            </li>
          ))}
          {order.status === "paid" ? <li className="text-muted-foreground">{formatQuantity(delivered)} of {formatQuantity(order.quantity)} received so far.</li> : null}
        </ul>
      ) : null}
      {order.closed_short ? <p className="text-xs text-warning">Closed short: {order.close_reason}</p> : null}
      {order.cancel_reason ? <p className="text-xs text-muted-foreground">Cancelled: {order.cancel_reason}</p> : null}

      <div className="flex flex-wrap gap-2">
        {actions.includes("approvePrice") ? <Button size="sm" onClick={approvePrice} disabled={pending}>Approve price</Button> : null}
        {actions.includes("returnPrice") ? <Button size="sm" variant="outline" onClick={() => setDialog("returnPrice")}>Return price</Button> : null}
        {actions.includes("pay") ? <Button size="sm" onClick={() => setDialog("pay")}>Record payment</Button> : null}
        {actions.includes("revise") ? <Button size="sm" variant="outline" onClick={() => setDialog("revise")}>Revise</Button> : null}
        {actions.includes("recordDelivery") ? <Button size="sm" onClick={() => setDialog("delivery")}>Record delivery</Button> : null}
        {actions.includes("closeShort") ? <Button size="sm" variant="ghost" onClick={() => setDialog("closeShort")}>Rest won&apos;t arrive</Button> : null}
        {order.receipt_path ? <Button size="sm" variant="ghost" onClick={openReceipt}>Receipt</Button> : null}
        {actions.includes("cancel") ? <Button size="sm" variant="ghost" onClick={() => setDialog("cancel")}>Cancel order</Button> : null}
      </div>

      <ReasonDialog open={dialog === "returnPrice"} onOpenChange={close} title="Return price" requireReason pending={pending}
        description="The purchaser can get a better quote and revise the order." confirmLabel="Return"
        onConfirm={(reason) => run(() => reviewPurchaseOrderAction({ ...target, decision: "return", reason }), { success: "Price returned." })} />
      <ReasonDialog open={dialog === "cancel"} onOpenChange={close} title={`Cancel order #${order.order_no}`} requireReason destructive
        pending={pending} description="The quantity goes back to the request's open balance." confirmLabel="Cancel order"
        onConfirm={(reason) => run(() => cancelPurchaseOrderAction({ ...target, reason }), { success: "Order cancelled." })} />
      <ReasonDialog open={dialog === "closeShort"} onOpenChange={close} title="The rest will not arrive" requireReason pending={pending}
        description={`${formatQuantity(delivered)} of ${formatQuantity(order.quantity)} ${request.unit} arrived. The order closes and the paid amount stays as actual cost.`}
        confirmLabel="Close order"
        onConfirm={(reason) => run(() => closeOrderShortAction({ ...target, reason }), { success: "Order closed." })} />
      {dialog === "revise" ? <OrderDialog open onOpenChange={close} request={request} order={order} /> : null}
      {dialog === "pay" ? <PaymentDialog open onOpenChange={close} order={order} /> : null}
      {dialog === "delivery" ? <DeliveryDialog open onOpenChange={close} order={order} unit={request.unit} itemName={request.item_name} /> : null}
    </div>
  );
}
