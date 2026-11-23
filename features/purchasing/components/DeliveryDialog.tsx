"use client";

import { useState } from "react";
import { recordDeliveryAction } from "@/actions/purchasing";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField, NativeSelect } from "@/components/app/FormField";
import { useRunAction } from "@/components/app/useRunAction";
import { manilaToday } from "@/lib/dates";
import { formatQuantity } from "@/lib/money";
import { CONDITION_LABELS, outstandingOnOrder } from "@/features/purchasing/utils/purchaseStatus";
import type { DeliveryCondition, OrderWithDeliveries } from "@/types/app";

/** Site engineer records one delivery drop against a paid order. */
export function DeliveryDialog({
  open, onOpenChange, order, unit, itemName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: OrderWithDeliveries;
  unit: string;
  itemName: string;
}) {
  const outstanding = outstandingOnOrder(order);
  const [deliveryDate, setDeliveryDate] = useState(manilaToday());
  const [quantity, setQuantity] = useState(String(outstanding));
  const [condition, setCondition] = useState<DeliveryCondition>("good");
  const [notes, setNotes] = useState("");
  const { pending, run } = useRunAction();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const ok = await run(
      () => recordDeliveryAction({ orderId: order.id, orderVersion: order.version, deliveryDate, quantity, condition, notes }),
      { success: "Delivery recorded. The cost now counts as actual." },
    );
    if (ok) onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Record delivery — order #{order.order_no}</DialogTitle>
          <DialogDescription>
            {itemName} from {order.supplier_name}: {formatQuantity(outstanding)} of {formatQuantity(order.quantity)} {unit} still to arrive.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Date received" htmlFor="d-date">
              <Input id="d-date" type="date" max={manilaToday()} value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} required />
            </FormField>
            <FormField label={`Quantity received (${unit})`} htmlFor="d-qty">
              <Input id="d-qty" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
            </FormField>
          </div>
          <FormField label="Condition" htmlFor="d-condition">
            <NativeSelect id="d-condition" value={condition} onChange={(e) => setCondition(e.target.value as DeliveryCondition)}>
              {Object.entries(CONDITION_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </NativeSelect>
          </FormField>
          <FormField label={condition === "good" ? "Notes (optional)" : "What was damaged?"} htmlFor="d-notes">
            <Textarea id="d-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} required={condition !== "good"} />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Record delivery"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
