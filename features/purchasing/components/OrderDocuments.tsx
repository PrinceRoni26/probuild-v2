"use client";

import { toast } from "sonner";
import { getOrderDocumentUrlAction } from "@/actions/purchasing";
import { formatDate } from "@/lib/dates";
import { formatPesoValue } from "@/lib/money";
import { cn } from "@/lib/utils";
import { PAYMENT_METHOD_LABELS, PAYMENT_TERMS_LABELS } from "@/features/purchasing/utils/purchaseStatus";
import type { OrderWithDeliveries, PurchaseOrderPoRow } from "@/types/app";

function termsText(po: PurchaseOrderPoRow) {
  if (po.payment_terms === "downpayment_credit") return `downpayment ${formatPesoValue(po.downpayment)}, balance due ${formatDate(po.balance_due_date)}`;
  if (po.payment_terms === "credit") return `credit, ${po.credit_days} days (due ${formatDate(po.balance_due_date)})`;
  return PAYMENT_TERMS_LABELS[po.payment_terms].toLowerCase();
}

type Row = {
  key: string;
  kind: "po" | "payment";
  id: string;
  name: string;
  sub: string;
  countsAs: string;
  amount: string;
  struck: boolean;
  note: string | null;
};

/** Every file on the order, labelled: a PO is an agreement, a receipt is a payment. */
export function OrderDocuments({ order }: { order: OrderWithDeliveries }) {
  const rows: Row[] = [
    ...order.pos.map((po) => ({
      key: `po-${po.id}`, kind: "po" as const, id: po.id, name: po.file_name,
      sub: `${po.po_number} · ${formatDate(po.po_date)} · ${termsText(po)}`,
      countsAs: "Agreement — not a payment", amount: `${formatPesoValue(order.total_price)} agreed`,
      struck: Boolean(po.replaced_at), note: po.replaced_at ? `Replaced: ${po.replace_reason ?? ""}` : null,
    })),
    ...order.payments.map((payment) => ({
      key: `pay-${payment.id}`, kind: "payment" as const, id: payment.id, name: payment.receipt_file_name,
      sub: `${payment.or_number} · ${formatDate(payment.paid_on)} · ${PAYMENT_METHOD_LABELS[payment.method].toLowerCase()}`,
      countsAs: "Payment", amount: `${formatPesoValue(payment.amount)} paid`,
      struck: Boolean(payment.voided_at), note: payment.voided_at ? `Voided: ${payment.void_reason ?? ""}` : null,
    })),
  ];
  if (rows.length === 0) return null;

  async function open(row: Row) {
    const result = await getOrderDocumentUrlAction({ kind: row.kind, id: row.id });
    if (!result.ok) toast.error(result.error);
    else window.open(result.data, "_blank", "noopener");
  }

  return (
    <section aria-label="Documents" className="min-w-0 rounded-xl border bg-card">
      <h4 className="px-4 pt-3 pb-2 font-semibold text-brand-deep">Documents</h4>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] text-sm">
          <thead className="border-y bg-muted/50 text-left text-xs tracking-wide text-muted-foreground uppercase">
            <tr>
              <th scope="col" className="px-4 py-2 font-semibold">Type</th>
              <th scope="col" className="px-3 py-2 font-semibold">Document</th>
              <th scope="col" className="px-3 py-2 font-semibold">Counts as</th>
              <th scope="col" className="px-4 py-2 text-right font-semibold">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row) => (
              <tr key={row.key} className={cn(row.struck && "text-muted-foreground")}>
                <td className="px-4 py-2.5">
                  <span className={cn("rounded-md px-2 py-0.5 text-xs font-semibold",
                    row.kind === "po" ? "border bg-secondary text-secondary-foreground" : "bg-brand-deep text-primary-foreground")}>
                    {row.kind === "po" ? "PO" : "Receipt"}
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  <button type="button" onClick={() => open(row)}
                    className={cn("text-left font-medium text-primary underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none", row.struck && "line-through")}>
                    {row.name}
                  </button>
                  <span className="block text-xs text-muted-foreground">{row.sub}</span>
                  {row.note ? <span className="block text-xs">{row.note}</span> : null}
                </td>
                <td className={cn("px-3 py-2.5", row.kind === "payment" && !row.struck && "font-medium text-success")}>{row.countsAs}</td>
                <td className={cn("px-4 py-2.5 text-right tabular-nums", row.kind === "payment" && !row.struck && "font-semibold", row.struck && "line-through")}>
                  {row.amount}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
