"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { BoardItem } from "@/features/purchasing/utils/purchaserBoard";
import { OrderDialog } from "@/features/purchasing/components/OrderDialog";
import { PaymentDialog } from "@/features/purchasing/components/PaymentDialog";

/** The purchaser's one next step on a request: order, revise a returned price, or pay. */
export function NextStepButton({ item }: { item: BoardItem }) {
  const [open, setOpen] = useState(false);
  const { request } = item;
  const focusOrder = request.orders.find((order) => order.id === item.focusOrderId);
  if (!item.primaryLabel) return null;
  const onOpenChange = (next: boolean) => setOpen(next);

  return (
    <>
      <Button size="lg" className="h-11 w-full text-base" onClick={() => setOpen(true)}>{item.primaryLabel}</Button>
      {open && (item.stage === "order" || item.stage === "first") ? <OrderDialog open onOpenChange={onOpenChange} request={request} /> : null}
      {open && item.stage === "returned" && focusOrder ? <OrderDialog open onOpenChange={onOpenChange} request={request} order={focusOrder} /> : null}
      {open && item.stage === "pay" && focusOrder ? <PaymentDialog open onOpenChange={onOpenChange} order={focusOrder} /> : null}
    </>
  );
}
