"use client";

import { useState } from "react";
import { CreditCard } from "lucide-react-gmea";
import type { GmeaRental, RentalPayment } from "@/features/gmea-rentals/types";
import { rentalCollectionSummary } from "@/features/gmea-rentals/utils/collectionCalculations";
import { rentalPaymentTypeLabels } from "@/features/gmea-rentals/utils/rentalIncomeSelectors";
import {
  formatRentalDate,
  formatRentalMoney,
  rentalPrimaryButtonClass,
} from "@/features/gmea-rentals/utils/rentalUi";
import GmeaRentalPaymentForm from "@/features/gmea-rentals/components/GmeaRentalPaymentForm";
import GmeaRentalVoidPaymentForm from "@/features/gmea-rentals/components/GmeaRentalVoidPaymentForm";
import { Pagination, usePagination } from "@/components/app/Pagination";

export default function GmeaRentalCollectionsSection({
  rental,
  canEdit,
}: {
  rental: GmeaRental;
  canEdit: boolean;
}) {
  const [recording, setRecording] = useState(false);
  const [voiding, setVoiding] = useState<RentalPayment | null>(null);
  const summary = rentalCollectionSummary(rental);
  const paymentPages = usePagination(rental.payments);
  const tone = {
    Unpaid: "bg-slate-100 text-slate-700",
    "Partially Paid": "bg-amber-100 text-amber-800",
    Paid: "bg-teal-100 text-teal-800",
  }[summary.status];

  const cards = [
    {
      label: "Total Rental Charge",
      value: summary.charge,
      caption: "Equipment billing total",
    },
    {
      label: "Amount Received",
      value: summary.received,
      caption: "Posted payments",
    },
    {
      label: "Remaining Balance",
      value: summary.balance,
      caption: "Still to be collected",
    },
  ];

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-950">
            Collections
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Payments, remaining balance, and complete audit history.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            disabled={summary.balance <= 0}
            onClick={() => setRecording(true)}
            className={rentalPrimaryButtonClass}
          >
            <CreditCard size={16} aria-hidden="true" /> Record payment
          </button>
        )}
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        {cards.map(({ label, value, caption }) => (
          <article
            key={label}
            className="min-h-28 rounded-2xl border border-transparent bg-white p-5 shadow-workspace"
          >
            <div className="flex items-center gap-2">
              <p className="text-sm font-medium text-slate-500">{label}</p>
            </div>
            <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 tabular-nums">
              {formatRentalMoney(value)}
            </p>
            <p className="mt-1 text-xs text-slate-500">{caption}</p>
          </article>
        ))}
      </div>

      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
        <span className="text-sm font-medium text-slate-600">
          Payment status
        </span>
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${tone}`}
        >
          {summary.status}
        </span>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200">
        <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">
            Payment history
          </h3>
        </div>
        <div className="divide-y divide-slate-100">
          {paymentPages.pageItems.map((payment) => (
            <article
              key={payment.id}
              className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 ${payment.status === "voided" ? "bg-rose-50/60 text-slate-500" : "bg-white"}`}
            >
              <div
                className={payment.status === "voided" ? "line-through" : ""}
              >
                <p className="font-semibold text-slate-950">
                  {formatRentalMoney(payment.amount)}{" "}
                  <span className="font-normal text-slate-500">·</span>{" "}
                  {formatRentalDate(payment.payment_date)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {[rentalPaymentTypeLabels[payment.payment_type ?? "unclassified"], payment.method, payment.reference_number, payment.notes]
                    .filter(Boolean)
                    .join(" · ") || "No additional details"}
                </p>
                {payment.status === "voided" && (
                  <p className="mt-1 text-xs font-medium text-rose-700 no-underline">
                    Voided: {payment.void_reason}
                  </p>
                )}
              </div>
              {canEdit && payment.status === "posted" && (
                <button
                  type="button"
                  onClick={() => setVoiding(payment)}
                  className="self-start rounded-lg px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 sm:self-auto"
                >
                  Void payment
                </button>
              )}
            </article>
          ))}
          {!rental.payments.length && (
            <p className="p-8 text-center text-sm text-slate-500">
              No payments recorded.
            </p>
          )}
        </div>
        <div className="px-3"><Pagination {...paymentPages} label="payments" /></div>
      </div>

      {recording && (
        <GmeaRentalPaymentForm
          rental={rental}
          onClose={() => setRecording(false)}
        />
      )}
      {voiding && (
        <GmeaRentalVoidPaymentForm
          rental={rental}
          payment={voiding}
          onClose={() => setVoiding(null)}
        />
      )}
    </section>
  );
}
