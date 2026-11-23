"use client";

import { recordOrderPaymentAction } from "@/actions/purchasing";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/app/FormField";
import { useRunAction } from "@/components/app/useRunAction";
import { formatPesoValue } from "@/lib/money";
import type { PurchaseOrderRow } from "@/types/app";

export function PaymentDialog({
  open, onOpenChange, order,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: PurchaseOrderRow;
}) {
  const { pending, run } = useRunAction();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.set("id", order.id);
    data.set("version", String(order.version));
    const ok = await run(() => recordOrderPaymentAction(data), { success: "Payment recorded." });
    if (ok) onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Record payment — order #{order.order_no}</DialogTitle>
          <DialogDescription>
            Pay {order.supplier_name} {formatPesoValue(order.total_price)}, then attach the official receipt or invoice.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          <FormField label="Payment reference (optional)" htmlFor="pay-ref" hint="Check number, transfer reference, OR number…">
            <Input id="pay-ref" name="paymentRef" maxLength={100} />
          </FormField>
          <FormField label="Receipt or invoice" htmlFor="pay-receipt" hint="PDF, PNG, or JPEG, up to 10 MB.">
            <Input id="pay-receipt" name="receipt" type="file" accept="application/pdf,image/png,image/jpeg" required />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending ? "Uploading…" : "Record payment"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
