"use client";

import { useState } from "react";
import { createPurchaseOrderAction, revisePurchaseOrderAction } from "@/actions/purchasing";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/app/FormField";
import { Notice } from "@/components/app/PageHeader";
import { useRunAction } from "@/components/app/useRunAction";
import {
  formatPeso, formatPesoValue, formatQuantity, lineTotalCents, parsePesoToCents, parseQuantityToHundredths, toCents,
} from "@/lib/money";
import { lastApprovedPrice, requestQuantities } from "@/features/purchasing/utils/purchaseStatus";
import type { OrderWithDeliveries, RequestWithOrders } from "@/types/app";

/** Purchaser places an order (a buying round) on an approved request, or revises an unpaid one. */
export function OrderDialog({
  open, onOpenChange, request, order,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  request: RequestWithOrders;
  order?: OrderWithDeliveries;
}) {
  const quantities = requestQuantities(request);
  const balance = quantities.balance + (order ? Number(order.quantity) : 0);
  const [quantity, setQuantity] = useState(order ? String(Number(order.quantity)) : String(balance));
  const [supplierName, setSupplierName] = useState(order?.supplier_name ?? "");
  const [unitPrice, setUnitPrice] = useState(order ? Number(order.unit_price).toFixed(2) : "");
  const [notes, setNotes] = useState(order?.notes ?? "");
  const { pending, run } = useRunAction();

  const approvedPrice = lastApprovedPrice({ ...request, orders: request.orders.filter((entry) => entry.id !== order?.id) });
  const qty = parseQuantityToHundredths(quantity);
  const price = parsePesoToCents(unitPrice);
  const totalCents = qty !== null && price !== null ? lineTotalCents(qty, price) : null;
  const needs = [
    approvedPrice === null ? "this is the first price for this request" : null,
    approvedPrice !== null && price !== null && price > toCents(approvedPrice) ? `the price is above the approved ${formatPesoValue(approvedPrice)}` : null,
    qty !== null && qty > Math.round(balance * 100) ? `the quantity is more than the ${formatQuantity(balance)} ${request.unit} balance` : null,
  ].filter(Boolean);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const fields = { quantity, supplierName, unitPrice, notes };
    const message = needs.length ? "Sent to the CEO for price approval." : "Order ready to pay.";
    const ok = order
      ? await run(() => revisePurchaseOrderAction({ ...fields, id: order.id, version: order.version }), { success: message })
      : await run(() => createPurchaseOrderAction({ ...fields, requestId: request.id }), { success: message });
    if (ok) onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{order ? `Revise order #${order.order_no}` : "Place order"}</DialogTitle>
          <DialogDescription>
            {request.item_name}: {formatQuantity(quantities.approved)} {request.unit} approved, {formatQuantity(balance)} {request.unit} left to order.
            {request.estimated_unit_cost !== null ? ` Estimate ${formatPesoValue(request.estimated_unit_cost)}/${request.unit}.` : ""}
          </DialogDescription>
        </DialogHeader>
        {order?.status === "price_returned" && order.return_reason ? <Notice tone="danger">CEO: {order.return_reason}</Notice> : null}
        <form onSubmit={submit} className="grid gap-3">
          <FormField label="Supplier" htmlFor="o-supplier">
            <Input id="o-supplier" name="supplierName" value={supplierName} onChange={(e) => setSupplierName(e.target.value)} required maxLength={200} />
          </FormField>
          <p className="text-sm text-muted-foreground">
            Quote ref.: {order?.quotation_ref ? <strong className="text-foreground">{order.quotation_ref}</strong> : "assigned automatically when you save"}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label={`Quantity (${request.unit})`} htmlFor="o-qty">
              <Input id="o-qty" name="quantity" data-kind="quantity" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
            </FormField>
            <FormField label="Unit price (₱)" htmlFor="o-price">
              <Input id="o-price" name="unitPrice" data-kind="peso" inputMode="decimal" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} required />
            </FormField>
          </div>
          <p className="text-sm">Total: <strong className="tabular-nums">{totalCents === null ? "—" : formatPeso(totalCents)}</strong></p>
          <Notice tone={needs.length ? "warning" : "info"}>
            {needs.length ? `Needs CEO approval because ${needs.join(" and ")}.` : "No CEO approval needed: within the approved balance and price."}
          </Notice>
          <FormField label="Notes (optional)" htmlFor="o-notes">
            <Textarea id="o-notes" name="notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
            <Button type="submit" loading={pending}>{pending ? "Saving…" : needs.length ? "Send to CEO" : "Save order"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
