"use client";

import { useState } from "react";
import { voidOrderPaymentAction } from "@/actions/purchasing";
import { Button } from "@/components/ui/button";
import { ReasonDialog } from "@/components/app/ReasonDialog";
import { useRunAction } from "@/components/app/useRunAction";
import { formatDate } from "@/lib/dates";
import { formatPeso, formatPesoValue } from "@/lib/money";
import { PAYMENT_METHOD_LABELS } from "@/features/purchasing/utils/purchaseStatus";
import { balanceDue, paymentSummary } from "@/features/purchasing/utils/orderProgress";
import type { OrderWithDeliveries, PurchasePaymentRow } from "@/types/app";

/** Payment side of an order (purchaser or Accounting). Only shown to roles that may see payments. */
export function OrderPaymentCard({ order, canVoid, dense = false }: { order: OrderWithDeliveries; canVoid: boolean; dense?: boolean }) {
  const [voiding, setVoiding] = useState<PurchasePaymentRow | null>(null);
  const { pending, run } = useRunAction();
  const p = paymentSummary(order);
  const due = balanceDue(order);
  const payments = [...order.payments].sort((a, b) => a.paid_on.localeCompare(b.paid_on));

  return (
    <section aria-label="Payment" className={dense ? "grid content-start gap-1.5" : "grid content-start gap-3 rounded-xl border bg-card p-4"}>
      {dense ? (
        <h4 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Payment · <span className="normal-case tracking-normal text-foreground tabular-nums">{formatPeso(p.paidCents)} of {formatPeso(p.totalCents)}</span></h4>
      ) : (<>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="font-semibold text-brand-deep">Payment</h4>
        <span className="text-xs text-muted-foreground">Recorded by the purchaser or Accounting</span>
      </div>
      <p>
        <span className="font-heading text-3xl font-bold tabular-nums text-brand-deep">{formatPeso(p.paidCents).replace(/\.00$/, "")}</span>
        <span className="text-sm text-muted-foreground"> of {formatPeso(p.totalCents)} paid</span>
      </p>
      <div className="grid gap-1">
        <div aria-hidden className="relative h-2 rounded-full bg-border">
          <span className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${p.paidPct}%` }} />
          {p.deliveredCents > 0 ? (
            <span className="absolute -top-1 -bottom-1 w-0.5 bg-warning" style={{ left: `calc(${p.deliveredPct}% - 1px)` }} />
          ) : null}
        </div>
        {p.deliveredCents > 0 ? (
          <p className="text-xs text-muted-foreground">Marker = value of what was delivered ({formatPeso(p.deliveredCents)})</p>
        ) : null}
      </div>
      </>)}
      {payments.length ? (
        <ul className={dense ? "grid gap-1 text-sm" : "divide-y text-sm"}>
          {payments.map((payment) => (
            <li key={payment.id} className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 ${dense ? "" : "py-2"}`}>
              <span className={payment.voided_at ? "text-muted-foreground line-through" : ""}>
                {formatDate(payment.paid_on)} · {PAYMENT_METHOD_LABELS[payment.method]} · {payment.or_number}
              </span>
              <span className="flex items-center gap-2">
                <strong className={`tabular-nums ${payment.voided_at ? "text-muted-foreground line-through" : ""}`}>
                  {formatPesoValue(payment.amount)}
                </strong>
                {canVoid && !payment.voided_at ? (
                  <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setVoiding(payment)}>Void</Button>
                ) : null}
              </span>
              {payment.voided_at ? <span className="w-full text-xs text-muted-foreground">Voided: {payment.void_reason}</span> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No payment yet.</p>
      )}
      {p.unpaidCents > 0 ? (
        <p className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 text-sm font-semibold text-warning">
          <span>{due ? `Balance due ${formatDate(due)}` : "Unpaid balance"}</span>
          <span className="tabular-nums">{formatPeso(p.unpaidCents)}</span>
        </p>
      ) : (
        <p className="text-sm font-semibold text-success">Fully paid</p>
      )}

      <ReasonDialog open={voiding !== null} onOpenChange={(open) => !open && setVoiding(null)} requireReason destructive pending={pending}
        title="Void this payment"
        description={voiding ? `${formatPesoValue(voiding.amount)} · ${voiding.or_number}. It stays in history and no longer counts as paid.` : undefined}
        confirmLabel="Void payment"
        onConfirm={(reason) => (voiding
          ? run(() => voidOrderPaymentAction({ id: voiding.id, version: voiding.version, reason }), {
            success: "Payment voided.", onSuccess: () => setVoiding(null),
          })
          : Promise.resolve(false))} />
    </section>
  );
}
