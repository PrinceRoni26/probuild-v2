"use client";

import { useState } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { manilaToday } from "@/lib/dates";
import { orderActionsFor, type PurchaseViewer } from "@/features/purchasing/utils/purchaseStatus";
import { orderChips, owedWarning } from "@/features/purchasing/utils/orderProgress";
import { OrderDeliveryCard } from "@/features/purchasing/components/OrderDeliveryCard";
import { OrderPaymentCard } from "@/features/purchasing/components/OrderPaymentCard";
import { OrderDocuments } from "@/features/purchasing/components/OrderDocuments";
import { UploadDocumentDialog } from "@/features/purchasing/components/UploadDocumentDialog";
import type { OrderWithDeliveries, RequestWithOrders } from "@/types/app";

/** Who may see PO files and payments (D-044). Engineers see delivery only. */
export const seesPayments = (viewer: PurchaseViewer) => ["ceo", "purchaser", "accounting"].includes(viewer.role);

/**
 * Delivery and payment, tracked separately, for an order past price approval:
 * status chips, an "owed for delivered goods" warning, the two cards, and the documents.
 */
export function OrderProgress({
  order, request, viewer, compact = false,
}: {
  order: OrderWithDeliveries;
  request: RequestWithOrders;
  viewer: PurchaseViewer;
  /** Purchaser's side panel (D-104): no explanation paragraph. */
  compact?: boolean;
}) {
  const [uploading, setUploading] = useState(false);
  if (!["approved", "issued", "settled"].includes(order.status)) return null;
  const money = seesPayments(viewer);
  const today = manilaToday();
  const actions = orderActionsFor(order, viewer);
  const chips = orderChips(order, money);
  const owed = money ? owedWarning(order, request.unit, today) : null;
  const allowPo = viewer.role === "purchaser";

  return (
    // Sized by its own width (container query), so it fits the narrow side panel and the wide project page.
    <div className="@container grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5" aria-label="Order progress">
          {chips.map((chip) => <StatusBadge key={chip.label} {...chip} />)}
        </div>
        {actions.includes("upload") ? (
          <Button size="sm" onClick={() => setUploading(true)}>
            <Upload aria-hidden /> {allowPo ? "Upload PO or receipt" : "Record payment"}
          </Button>
        ) : null}
      </div>

      {owed ? (
        <Notice tone="warning"><strong>{owed.headline}</strong> {owed.detail}</Notice>
      ) : null}

      {order.status !== "approved" ? (
        <div className={money ? "grid gap-3 @xl:grid-cols-2 [&>*]:min-w-0" : "grid gap-3"}>
          <OrderDeliveryCard order={order} unit={request.unit} neededBy={request.needed_by} today={today} />
          {money ? <OrderPaymentCard order={order} canVoid={actions.includes("voidPayment")} /> : null}
        </div>
      ) : compact ? null : (
        <p className="text-sm text-muted-foreground">
          {money
            ? "Price approved. Upload the PO (an agreement, not a payment), or the receipt if you paid in cash with no PO. Deliveries can be recorded after that."
            : "Price approved. The purchaser uploads the PO next; you can record deliveries after that."}
        </p>
      )}

      {money ? <OrderDocuments order={order} /> : null}

      {uploading ? (
        <UploadDocumentDialog order={order} itemName={request.item_name} unit={request.unit} allowPo={allowPo}
          onClose={() => setUploading(false)} />
      ) : null}
    </div>
  );
}
