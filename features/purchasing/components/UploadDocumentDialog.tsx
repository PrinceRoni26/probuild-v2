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
import { PAYMENT_TERMS_LABELS, activePo, orderMoney } from "@/features/purchasing/utils/purchaseStatus";
import { PaymentFields } from "@/features/purchasing/components/PaymentFields";
import { useSupplierTerms } from "@/features/purchasing/components/SupplierTerms";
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
  order, itemName, unit, allowPo, onClose, startWith,
}: {
  order: OrderWithDeliveries;
  itemName: string;
  unit: string;
  /** Purchaser only: Accounting records payments, not POs. */
  allowPo: boolean;
  onClose: () => void;
  /** Open on the payment form (e.g. from "Pay the supplier"). */
  startWith?: Kind;
}) {
  const current = activePo(order);
  const money = orderMoney(order);
  const [kind, setKind] = useState<Kind>(startWith ?? (allowPo && !current && money.paidCents === 0 ? "po" : "payment"));
  const today = manilaToday();
  const [poDate, setPoDate] = useState(today);
  // Start with this order's PO terms, else the terms this supplier got last time (D-052).
  const rememberedTerms = useSupplierTerms(order.supplier_name);
  const [terms, setTerms] = useState<PoPaymentTerms>(current?.payment_terms ?? rememberedTerms ?? "downpayment_credit");
  // "Pay before delivery" is usually paid the same day: record it with the PO (D-052).
  const [payNow, setPayNow] = useState(true);
  const [creditDays, setCreditDays] = useState("30");
  const [dueDate, setDueDate] = useState(addDays(today, 30));
  const [amount, setAmount] = useState(money.unpaidCents > 0 ? (money.unpaidCents / 100).toFixed(2) : "");
  const { pending, run } = useRunAction();

  const thisCents = parsePesoToCents(amount) ?? 0;
  const tooMuch = thisCents > money.unpaidCents;
  const withPayment = kind === "po" && terms === "pay_before_delivery" && payNow && money.unpaidCents > 0;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.set("id", order.id);
    data.set("version", String(order.version));
    if (kind === "payment") {
      const ok = await run(() => recordOrderPaymentAction(data), { success: "Payment recorded." });
      if (ok) onClose();
      return;
    }
    let orderVersion: number | null = null;
    const saved = await run(() => uploadOrderPoAction(data), {
      success: withPayment ? undefined : "PO saved. The site engineer can record deliveries.",
      onSuccess: (result) => { orderVersion = result.orderVersion; },
    });
    if (!saved) return;
    if (!withPayment) return onClose();
    // Same form, second step: the payment, against the order as the PO left it.
    const payment = new FormData();
    for (const key of ["amount", "paidOn", "orNumber", "method", "notes"]) payment.set(key, String(data.get(key) ?? ""));
    const receipt = data.get("receiptFile");
    if (receipt) payment.set("file", receipt);
    payment.set("id", order.id);
    payment.set("version", String(orderVersion ?? order.version + 1));
    const paid = await run(() => recordOrderPaymentAction(payment), { success: "PO saved and payment recorded." });
    if (paid) return onClose();
    // The PO is saved; keep the form open on the payment so it can be fixed and sent again.
    setKind("payment");
  }

  const submitLabel = kind === "po"
    ? (withPayment ? `Save PO and payment of ${formatPeso(thisCents)}` : current ? "Replace PO — not paid" : "Save PO — not paid")
    : `Record payment of ${formatPeso(thisCents)}`;

  return (
    <ResponsiveSheet onClose={onClose} dismissible={!pending}
      title={`Upload a document · Order #${order.order_no}`}
      description={`${itemName}, ${formatQuantity(order.quantity)} ${unit} · ${order.supplier_name} · approved total ${formatPesoValue(order.total_price)}`}
      footer={
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>Cancel</Button>
          <Button type="submit" form="upload-document-form" loading={pending} disabled={(kind === "payment" || withPayment) && tooMuch}>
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
                    <Input id="po-down" data-kind="peso" name="downpayment" inputMode="decimal" required placeholder="₱0.00" />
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
            {withPayment ? null : (
              <p className="flex gap-2 rounded-lg bg-brand-soft px-3 py-2 text-sm text-brand-deep">
                <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
                <span>
                  A PO <strong>does not count as payment</strong>. The order becomes &ldquo;PO issued — {formatPeso(money.unpaidCents)} unpaid&rdquo;.
                  The site engineer can start recording deliveries.
                  {terms === "downpayment_credit" ? " Record the downpayment as a receipt when you pay it." : ""}
                </span>
              </p>
            )}
            <DocumentFileField id="po-file" label="PO file (signed copy)" />
            {terms === "pay_before_delivery" && money.unpaidCents > 0 ? (
              <label className="flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-sm has-checked:border-primary has-checked:bg-brand-soft">
                <input type="checkbox" checked={payNow} onChange={(event) => setPayNow(event.target.checked)} className="mt-0.5 size-4 accent-primary" />
                <span className="grid gap-0.5">
                  <span className="font-semibold">Already paid — record the payment too</span>
                  <span className="text-muted-foreground">Saves the PO and the receipt together. Untick to record the payment later.</span>
                </span>
              </label>
            ) : null}
            {withPayment ? <PaymentFields money={money} amount={amount} onAmountChange={setAmount} fileName="receiptFile" /> : null}
          </>
        ) : (
          <PaymentFields money={money} amount={amount} onAmountChange={setAmount} />
        )}
      </form>
    </ResponsiveSheet>
  );
}
