"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { closeOrderShortAction, recordDeliveryAction } from "@/actions/purchasing";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/app/FormField";
import { ReasonDialog } from "@/components/app/ReasonDialog";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useRunAction } from "@/components/app/useRunAction";
import { formatDate, manilaToday } from "@/lib/dates";
import { formatQuantity, parseQuantityToHundredths } from "@/lib/money";
import { cn } from "@/lib/utils";
import { CONDITION_LABELS, deliveredQuantity, outstandingOnOrder } from "@/features/purchasing/utils/purchaseStatus";
import type { DeliveryCondition, OrderWithDeliveries } from "@/types/app";

const CONDITIONS: { value: DeliveryCondition; label: string }[] = [
  { value: "good", label: "Good" },
  { value: "partly_damaged", label: "Some damaged" },
  { value: "damaged", label: "Damaged" },
];

const daysLate = (neededBy: string | undefined) =>
  neededBy ? Math.round((Date.parse(`${manilaToday()}T00:00:00Z`) - Date.parse(`${neededBy}T00:00:00Z`)) / 86_400_000) : 0;

/** Site engineer records one delivery drop against an order with a PO or payment. Big targets for use on site. */
export function DeliveryDialog({
  open, onOpenChange, order, unit, itemName, projectName, neededBy,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: OrderWithDeliveries;
  unit: string;
  itemName: string;
  projectName?: string;
  neededBy?: string;
}) {
  const outstanding = outstandingOnOrder(order);
  const received = deliveredQuantity(order);
  const [deliveryDate, setDeliveryDate] = useState(manilaToday());
  const [quantity, setQuantity] = useState(String(outstanding));
  const [condition, setCondition] = useState<DeliveryCondition>("good");
  const [notes, setNotes] = useState("");
  const [closing, setClosing] = useState(false);
  const { pending, run, isRunning } = useRunAction();

  const typed = parseQuantityToHundredths(quantity);
  const typedValue = typed === null ? null : typed / 100;
  const completes = typed !== null && typed === Math.round(outstanding * 100);
  const tooMany = typed !== null && typed > Math.round(outstanding * 100);
  const late = daysLate(neededBy);
  const step = (delta: number) => setQuantity(String(Math.min(outstanding, Math.max(0, (typedValue ?? 0) + delta))));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const ok = await run(
      () => recordDeliveryAction({ orderId: order.id, orderVersion: order.version, deliveryDate, quantity, condition, notes }),
      { success: "Delivery recorded. The cost now counts as actual.", key: "deliver" },
    );
    if (ok) onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[94dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading text-xl text-brand-deep">Record delivery</DialogTitle>
          <DialogDescription>{projectName ? `${projectName} · ` : ""}Order #{order.order_no}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-2 rounded-xl border bg-card p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-lg font-semibold">{itemName}</p>
              <p className="text-sm text-muted-foreground">{order.supplier_name}{order.po_issued_at ? ` · PO issued ${formatDate(order.po_issued_at.slice(0, 10))}` : ""}</p>
            </div>
            {late > 0 ? <StatusBadge label={`${late} ${late === 1 ? "day" : "days"} late`} tone="danger" /> : null}
          </div>
          <div aria-hidden className="h-2 overflow-hidden rounded-full bg-border">
            <div className="h-full bg-brand-deep" style={{ width: `${(received / Math.max(Number(order.quantity), 1)) * 100}%` }} />
          </div>
          <p className="flex justify-between text-sm">
            <span><strong className="tabular-nums">{formatQuantity(received)}</strong> of {formatQuantity(order.quantity)} {unit} received</span>
            <span className="font-semibold text-primary tabular-nums">{formatQuantity(outstanding)} to arrive</span>
          </p>
        </div>

        <form onSubmit={submit} className="grid gap-4">
          <FormField label="Date received" htmlFor="d-date">
            <Input id="d-date" name="deliveryDate" type="date" max={manilaToday()} value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} required className="h-11" />
          </FormField>

          <div className="grid gap-2">
            <label htmlFor="d-qty" className="text-sm font-medium">Quantity received ({unit})</label>
            <div className="grid grid-cols-[3.25rem_1fr_3.25rem] gap-2">
              <Button type="button" variant="outline" className="h-13" onClick={() => step(-1)} aria-label={`One less ${unit}`}><Minus /></Button>
              <Input id="d-qty" name="quantity" data-kind="quantity" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} required
                aria-invalid={tooMany || undefined} className="h-13 text-center text-2xl font-semibold tabular-nums" />
              <Button type="button" variant="outline" className="h-13" onClick={() => step(1)} aria-label={`One more ${unit}`}><Plus /></Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="outline" className={cn("h-10 rounded-full", completes && "border-primary bg-brand-soft text-secondary-foreground")}
                aria-pressed={completes} onClick={() => setQuantity(String(outstanding))}>
                All {formatQuantity(outstanding)} remaining
              </Button>
              {completes ? <span className="text-sm font-medium text-success">Completes this order</span> : null}
              {tooMany ? <span className="text-sm font-medium text-danger">Only {formatQuantity(outstanding)} {unit} are still to arrive.</span> : null}
            </div>
          </div>

          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">Condition</legend>
            <div className="grid grid-cols-3 gap-2">
              {CONDITIONS.map((option) => (
                <label key={option.value} className={cn(
                  "flex min-h-12 cursor-pointer items-center justify-center rounded-lg border border-input px-2 text-center text-sm font-medium transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                  condition === option.value ? "border-2 border-primary bg-brand-soft text-secondary-foreground" : "hover:bg-muted",
                )}>
                  <input type="radio" name="condition" value={option.value} checked={condition === option.value}
                    onChange={() => setCondition(option.value)} className="sr-only" />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>

          <FormField label={condition === "good" ? "Notes (optional)" : "What was damaged? (required)"} htmlFor="d-notes">
            <Textarea id="d-notes" name="notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} required={condition !== "good"}
              placeholder="e.g. Delivered by truck, received by foreman" />
          </FormField>

          {order.deliveries.length ? (
            <div className="grid gap-1">
              <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Earlier deliveries</h3>
              <ul className="grid gap-0.5 text-sm">
                {order.deliveries.map((delivery) => (
                  <li key={delivery.id} className="flex justify-between gap-3">
                    <span className="tabular-nums">{formatDate(delivery.delivery_date)} · {formatQuantity(delivery.quantity)} {unit}</span>
                    <span className={delivery.condition === "good" ? "text-success" : "text-danger"}>{CONDITION_LABELS[delivery.condition]}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="grid gap-2 border-t pt-4">
            <Button type="submit" size="lg" className="h-12 text-base" loading={isRunning("deliver")} disabled={tooMany || pending}>
              {isRunning("deliver") ? "Saving…" : `Record ${typedValue === null ? "" : formatQuantity(typedValue)} ${unit} received`}
            </Button>
            <Button type="button" variant="link" onClick={() => setClosing(true)}>The rest won&apos;t arrive — close order short</Button>
          </div>
        </form>

        <ReasonDialog open={closing} onOpenChange={setClosing} title="The rest will not arrive" requireReason pending={isRunning("close")}
          description={`${formatQuantity(received)} of ${formatQuantity(order.quantity)} ${unit} arrived. Deliveries close. The full order amount stays as cost and stays owed until the CEO changes the order.`}
          confirmLabel="Close order"
          onConfirm={async (reason) => {
            const ok = await run(() => closeOrderShortAction({ id: order.id, version: order.version, reason }), { success: "Order closed.", key: "close" });
            if (ok) onOpenChange(false);
            return ok;
          }} />
      </DialogContent>
    </Dialog>
  );
}
