"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import { recordOrderPaymentAction, uploadOrderPoAction } from "@/actions/purchasing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField, NativeSelect } from "@/components/app/FormField";
import { ResponsiveSheet } from "@/components/app/ResponsiveSheet";
import { useRunAction } from "@/components/app/useRunAction";
import { manilaToday } from "@/lib/dates";
import { formatPeso, formatPesoValue, formatQuantity, parsePesoToCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import { PAYMENT_METHOD_LABELS, PAYMENT_TERMS_LABELS, activePo, orderMoney } from "@/features/purchasing/utils/purchaseStatus";
import { DocumentFileField } from "@/features/purchasing/components/DocumentFileField";
import type { OrderWithDeliveries, PoPaymentTerms } from "@/types/app";

type Kind = "po" | "payment";

function addDays(iso: string, days: number) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function KindOption({ kind, current, title, text, onPick }: { kind: Kind; current: Kind; title: string; text: string; onPick: (kind: Kind) => void }) {
  const selected = kind === current;
  return (
    <label className={cn("flex cursor-pointer gap-2 rounded-xl border p-3 focus-within:ring-3 focus-within:ring-ring/50",
      selected ? "border-primary bg-brand-soft ring-1 ring-primary" : "hover:bg-muted/40")}>
      <input type="radio" name="kind" value={kind} checked={selected} onChange={() => onPick(kind)} className="mt-1 size-4 shrink-0 self-start accent-primary" />
      <span className="grid gap-0.5">
        <span className="font-semibold">{title}</span>
        <span className="text-xs text-muted-foreground">{text}</span>
      </span>
    </label>
  );
}

/**
 * "Upload PO or receipt" (D-044). The purchaser chooses what the file is; Accounting records
 * payments only. A PO never records a payment; a payment can never exceed the unpaid balance.
 */
export function UploadDocumentDialog({
  order, itemName, unit, allowPo, onClose,
}: {
  order: OrderWithDeliveries;
  itemName: string;
  unit: string;
  /** Purchaser only: Accounting records payments, not POs. */
  allowPo: boolean;
  onClose: () => void;
}) {
  const current = activePo(order);
  const money = orderMoney(order);
  const [kind, setKind] = useState<Kind>(allowPo && !current && money.paidCents === 0 ? "po" : "payment");
  const today = manilaToday();
  const [poDate, setPoDate] = useState(today);
  const [terms, setTerms] = useState<PoPaymentTerms>("downpayment_credit");
  const [creditDays, setCreditDays] = useState("30");
  const [dueDate, setDueDate] = useState(addDays(today, 30));
  const [amount, setAmount] = useState(money.unpaidCents > 0 ? (money.unpaidCents / 100).toFixed(2) : "");
  const { pending, run } = useRunAction();

  const thisCents = parsePesoToCents(amount) ?? 0;
  const afterCents = money.unpaidCents - thisCents;
  const tooMuch = thisCents > money.unpaidCents;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.set("id", order.id);
    data.set("version", String(order.version));
    const ok = await run(() => (kind === "po" ? uploadOrderPoAction(data) : recordOrderPaymentAction(data)), {
      success: kind === "po" ? "PO saved. The site engineer can record deliveries." : "Payment recorded.",
    });
    if (ok) onClose();
  }

  const submitLabel = kind === "po"
    ? (current ? "Replace PO — not paid" : "Save PO — not paid")
    : `Record payment of ${formatPeso(thisCents)}`;

  return (
    <ResponsiveSheet onClose={onClose} dismissible={!pending}
      title={`Upload a document · Order #${order.order_no}`}
      description={`${itemName}, ${formatQuantity(order.quantity)} ${unit} · ${order.supplier_name} · approved total ${formatPesoValue(order.total_price)}`}
      footer={
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>Cancel</Button>
          <Button type="submit" form="upload-document-form" loading={pending} disabled={kind === "payment" && (tooMuch || thisCents === 0)}>
            {pending ? "Uploading…" : submitLabel}
          </Button>
        </div>
      }>
      <form id="upload-document-form" onSubmit={submit} className="grid gap-4">
        {allowPo ? (
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">What are you uploading?</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              <KindOption kind="po" current={kind} onPick={setKind} title={current ? "Replace the PO" : "Purchase order (PO)"}
                text="The agreement with the supplier. Nothing paid by this." />
              <KindOption kind="payment" current={kind} onPick={setKind} title="Receipt or invoice"
                text="Proof that we paid the supplier — full or part." />
            </div>
          </fieldset>
        ) : null}

        {kind === "po" ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="PO number" htmlFor="po-number">
                <Input id="po-number" name="poNumber" required maxLength={60} defaultValue={current?.po_number ?? ""} />
              </FormField>
              <FormField label="PO date" htmlFor="po-date">
                <Input id="po-date" name="poDate" type="date" required max={today} value={poDate}
                  onChange={(event) => setPoDate(event.target.value)} />
              </FormField>
            </div>
            <FormField label="Payment terms on the PO" htmlFor="po-terms">
              <NativeSelect id="po-terms" name="paymentTerms" value={terms} className="h-10"
                onChange={(event) => setTerms(event.target.value as PoPaymentTerms)}>
                {Object.entries(PAYMENT_TERMS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </NativeSelect>
            </FormField>
            {terms === "downpayment_credit" || terms === "credit" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {terms === "downpayment_credit" ? (
                  <FormField label="Downpayment" htmlFor="po-down">
                    <Input id="po-down" name="downpayment" inputMode="decimal" required placeholder="₱0.00" />
                  </FormField>
                ) : (
                  <FormField label="Credit days" htmlFor="po-days">
                    <Input id="po-days" name="creditDays" type="number" min={1} max={365} required value={creditDays}
                      onChange={(event) => {
                        setCreditDays(event.target.value);
                        const days = Number(event.target.value);
                        if (days > 0 && poDate) setDueDate(addDays(poDate, days));
                      }} />
                  </FormField>
                )}
                <FormField label="Balance due" htmlFor="po-due">
                  <Input id="po-due" name="balanceDueDate" type="date" required min={poDate} value={dueDate}
                    onChange={(event) => setDueDate(event.target.value)} />
                </FormField>
              </div>
            ) : null}
            {current ? (
              <FormField label="Why replace the current PO?" htmlFor="po-replace" hint={`Current: ${current.po_number}. It stays in history.`}>
                <Input id="po-replace" name="replaceReason" required maxLength={1000} />
              </FormField>
            ) : null}
            <p className="flex gap-2 rounded-lg bg-brand-soft px-3 py-2 text-sm text-brand-deep">
              <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>
                A PO <strong>does not count as payment</strong>. The order becomes &ldquo;PO issued — {formatPeso(money.unpaidCents)} unpaid&rdquo;.
                The site engineer can start recording deliveries.
                {terms === "downpayment_credit" ? " Record the downpayment as a receipt when you pay it." : ""}
              </span>
            </p>
            <DocumentFileField id="po-file" label="PO file (signed copy)" />
          </>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Amount paid" htmlFor="pay-amount">
                <Input id="pay-amount" name="amount" inputMode="decimal" required value={amount} aria-invalid={tooMuch}
                  onChange={(event) => setAmount(event.target.value)} />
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
                <span className="bg-brand-deep" style={{ width: `${(money.paidCents / Math.max(money.totalCents, 1)) * 100}%` }} />
                <span className="bg-primary" style={{ width: `${(Math.min(thisCents, money.unpaidCents) / Math.max(money.totalCents, 1)) * 100}%` }} />
              </div>
              <dl className="grid grid-cols-3 gap-2 text-sm">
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
            <DocumentFileField id="pay-file" label="Receipt or invoice file" />
          </>
        )}
      </form>
    </ResponsiveSheet>
  );
}
