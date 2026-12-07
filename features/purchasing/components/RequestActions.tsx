"use client";

import { useState } from "react";
import {
  cancelPurchaseRequestAction, closePurchaseRequestAction, reviewPurchaseRequestAction, withdrawPurchaseRequestAction,
} from "@/actions/purchasing";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/app/ConfirmDialog";
import { ReasonDialog } from "@/components/app/ReasonDialog";
import { useRunAction } from "@/components/app/useRunAction";
import { useConfirm } from "@/components/app/useConfirm";
import { formatQuantity } from "@/lib/money";
import { isWithdrawnRequest, requestActionsFor, requestQuantities, type PurchaseViewer } from "@/features/purchasing/utils/purchaseStatus";
import { OrderDialog } from "@/features/purchasing/components/OrderDialog";
import { PurchaseRequestDialog, type PlannedLineOption } from "@/features/purchasing/components/PurchaseRequestDialog";
import type { PersonOption, RequestWithOrders } from "@/types/app";

type OpenDialog = null | "return" | "withdraw" | "cancel" | "close" | "order" | "resubmit" | "more";

export function RequestActions({
  request, viewer, purchasers, plannedLines,
}: {
  request: RequestWithOrders;
  viewer: PurchaseViewer;
  purchasers: PersonOption[];
  plannedLines: PlannedLineOption[];
}) {
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const { pending, run, isRunning } = useRunAction();
  const { confirm, confirmDialog } = useConfirm();
  const actions = requestActionsFor(request, viewer);
  const target = { id: request.id, version: request.version };
  const close = (open: boolean) => !open && setDialog(null);
  const { balance } = requestQuantities(request);

  async function approve() {
    const ok = await confirm({
      title: `Approve request #${request.request_no}?`,
      description: `${formatQuantity(request.quantity)} ${request.unit} of ${request.item_name}.${request.above_estimate ? ` Above the estimate: ${request.above_estimate_reason}` : ""}`,
      confirmLabel: "Approve request",
    });
    if (!ok) return;
    run(() => reviewPurchaseRequestAction({ ...target, decision: "approve" }), { success: "Request approved. The purchaser can order it.", key: "approve" });
  }

  if (actions.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {actions.includes("approve") ? <Button size="sm" onClick={approve} loading={isRunning("approve")} disabled={pending}>Approve request</Button> : null}
      {actions.includes("return") ? <Button size="sm" variant="outline" onClick={() => setDialog("return")}>Return</Button> : null}
      {actions.includes("order") && balance > 0 ? <Button size="sm" onClick={() => setDialog("order")}>Place order</Button> : null}
      {actions.includes("resubmit") ? (
        <Button size="sm" onClick={() => setDialog("resubmit")}>{isWithdrawnRequest(request) ? "Edit & resend" : "Revise & resubmit"}</Button>
      ) : null}
      {actions.includes("withdraw") ? <Button size="sm" variant="outline" onClick={() => setDialog("withdraw")}>Withdraw to edit</Button> : null}
      {actions.includes("requestMore") ? <Button size="sm" variant="outline" onClick={() => setDialog("more")}>Request more</Button> : null}
      {actions.includes("close") && balance > 0 ? <Button size="sm" variant="ghost" onClick={() => setDialog("close")}>Close — rest not needed</Button> : null}
      {actions.includes("cancel") ? <Button size="sm" variant="ghost" onClick={() => setDialog("cancel")}>Cancel request</Button> : null}

      <ReasonDialog open={dialog === "return"} onOpenChange={close} title="Return request" requireReason pending={isRunning("dialog")}
        description="The site engineer can revise and resubmit." confirmLabel="Return"
        onConfirm={(reason) => run(() => reviewPurchaseRequestAction({ ...target, decision: "return", reason }), { success: "Request returned.", key: "dialog" })} />
      <ConfirmDialog open={dialog === "withdraw"} onOpenChange={close} title={`Withdraw request #${request.request_no}?`} pending={isRunning("dialog")}
        description="It leaves the CEO's queue and comes back to you to edit and resend. You can also cancel it from there."
        confirmLabel="Withdraw request"
        onConfirm={() => run(() => withdrawPurchaseRequestAction(target), { success: "Request withdrawn. Edit it and resend when ready.", key: "dialog" })} />
      <ReasonDialog open={dialog === "cancel"} onOpenChange={close} title={`Cancel request #${request.request_no}`} requireReason destructive
        pending={isRunning("dialog")} description="It stays in history as cancelled." confirmLabel="Cancel request"
        onConfirm={(reason) => run(() => cancelPurchaseRequestAction({ ...target, reason }), { success: "Request cancelled.", key: "dialog" })} />
      <ReasonDialog open={dialog === "close"} onOpenChange={close} title={`Close request #${request.request_no}`} requireReason pending={isRunning("dialog")}
        description={`The remaining ${formatQuantity(balance)} ${request.unit} will not be ordered. Orders with a PO or payment still deliver.`}
        confirmLabel="Close request"
        onConfirm={(reason) => run(() => closePurchaseRequestAction({ ...target, reason }), { success: "Request closed.", key: "dialog" })} />
      {dialog === "order" ? <OrderDialog open onOpenChange={close} request={request} /> : null}
      {dialog === "resubmit" ? (
        <PurchaseRequestDialog open onOpenChange={close} purchasers={purchasers} mode={{ kind: "resubmit", request, plannedLines }} />
      ) : null}
      {dialog === "more" ? (
        <PurchaseRequestDialog open onOpenChange={close} purchasers={purchasers}
          mode={{ kind: "create", projectId: request.project_id, plannedLines,
            preset: { estimateItemId: request.estimate_item_id, itemName: request.item_name, unit: request.unit } }} />
      ) : null}
      {confirmDialog}
    </div>
  );
}
