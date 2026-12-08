"use client";

import { Input } from "@/components/ui/input";
import { FormField, NativeSelect } from "@/components/app/FormField";
import { manilaToday } from "@/lib/dates";
import { formatPeso, parsePesoToCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import { PAYMENT_METHOD_LABELS, orderMoney } from "@/features/purchasing/utils/purchaseStatus";
import { DocumentFileField } from "@/features/purchasing/components/DocumentFileField";

/**
 * The payment part of "Upload PO or receipt": amount (never above the unpaid balance),
 * date, OR no., method, a live "after this payment" bar, notes and the receipt file.
 * Used alone, or under the PO when the PO is paid at once (D-052). `fileName` lets the
 * receipt file sit next to a PO file in the same form.
 */
export function PaymentFields({
  money, amount, onAmountChange, fileName = "file",
}: {
  money: ReturnType<typeof orderMoney>;
  amount: string;
  onAmountChange: (value: string) => void;
  fileName?: string;
}) {
  const today = manilaToday();
  const thisCents = parsePesoToCents(amount) ?? 0;
  const afterCents = money.unpaidCents - thisCents;
  const tooMuch = thisCents > money.unpaidCents;

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Amount paid" htmlFor="pay-amount">
          <Input id="pay-amount" data-kind="peso" name="amount" inputMode="decimal" required value={amount} aria-invalid={tooMuch}
            onChange={(event) => onAmountChange(event.target.value)} />
        </FormField>
        <FormField label="Date paid" htmlFor="pay-date">
          <Input id="pay-date" name="paidOn" type="date" required max={today} defaultValue={today} />
        </FormField>
        <FormField label="OR / invoice no." htmlFor="pay-or">
          <Input id="pay-or" name="orNumber" required maxLength={60} />
        </FormField>
        <FormField label="Paid by" htmlFor="pay-method">
          <NativeSelect id="pay-method" name="method" defaultValue="check" className="h-10">
            {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </NativeSelect>
        </FormField>
      </div>
      <div className="grid gap-2 rounded-xl border p-3" aria-live="polite">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">After this payment</p>
        <div aria-hidden className="flex h-2 overflow-hidden rounded-full bg-border">
          <span className="bg-primary" style={{ width: `${(money.paidCents / Math.max(money.totalCents, 1)) * 100}%` }} />
          <span className="bg-chart-2" style={{ width: `${(Math.min(thisCents, money.unpaidCents) / Math.max(money.totalCents, 1)) * 100}%` }} />
        </div>
        <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          <div><dt className="text-xs text-muted-foreground">Paid before</dt><dd className="font-semibold tabular-nums">{formatPeso(money.paidCents)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">This payment</dt><dd className="font-semibold tabular-nums">{formatPeso(thisCents)}</dd></div>
          <div>
            <dt className="text-xs text-muted-foreground">Balance</dt>
            <dd className={cn("font-semibold tabular-nums", tooMuch ? "text-danger" : afterCents === 0 ? "text-success" : "")}>
              {tooMuch ? "More than the balance" : `${formatPeso(afterCents)}${afterCents === 0 ? " — fully paid" : ""}`}
            </dd>
          </div>
        </dl>
      </div>
      <p className="text-sm text-muted-foreground">
        A payment can&apos;t be more than the balance ({formatPeso(money.unpaidCents)}). To pay more, the order&apos;s price or quantity has to change first (CEO approval).
      </p>
      <FormField label="Notes (optional)" htmlFor="pay-notes">
        <Input id="pay-notes" name="notes" maxLength={1000} placeholder="e.g. Downpayment per PO" />
      </FormField>
      <DocumentFileField id="pay-file" name={fileName} label="Receipt or invoice file" />
    </>
  );
}

