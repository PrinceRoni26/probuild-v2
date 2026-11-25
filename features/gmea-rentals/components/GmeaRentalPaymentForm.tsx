"use client";
import { withGmeaEntrySession } from "@/features/gmea-forms/components/GmeaEntrySession";
import GmeaMoneyInput from "@/features/gmea-forms/components/GmeaMoneyInput";

import { useState } from "react";
import type { GmeaRental, RentalPaymentType } from "@/features/gmea-rentals/types";
import { rentalPaymentTypeLabels } from "@/features/gmea-rentals/utils/rentalIncomeSelectors";
import { rentalCollectionSummary } from "@/features/gmea-rentals/utils/collectionCalculations";
import { formatRentalMoney, rentalInputClass } from "@/features/gmea-rentals/utils/rentalUi";
import { useGmeaRentalCollectionMutation } from "@/features/gmea-rentals/hooks/useGmeaRentalCollectionMutation";
import OptionalFieldIndicator from "@/features/gmea-legacy/workspace/OptionalFieldIndicator";
import GmeaRentalsDialog from "@/features/gmea-rentals/components/GmeaRentalsDialog";
import GmeaSavedInput from "@/features/gmea-inputs/components/GmeaSavedInput";

function today() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
}

function GmeaRentalPaymentForm({
  rental,
  onClose,
}: {
  rental: GmeaRental;
  onClose: () => void;
}) {
  const balance = rentalCollectionSummary(rental).balance;
  const [form, setForm] = useState({
    id: crypto.randomUUID(),
    amount: balance.toString(),
    payment_date: today(),
    payment_type: "full_payment" as RentalPaymentType,
    method: "",
    reference_number: "",
    notes: "",
  });
  const { save, pending, error } = useGmeaRentalCollectionMutation(rental);

  function submit() {
    void save({
      kind: "record_payment",
      value: { ...form, amount: Number(form.amount) },
    })
      .then(onClose)
      .catch(() => undefined);
  }

  return (
    <GmeaRentalsDialog
      title="Record payment"
      description="Add a payment received for this rental."
      onClose={onClose}
      onSave={submit}
      pending={pending}
      error={error}
      saveLabel="Record payment"
    >
      <div className="space-y-4">
        <label className="block space-y-1.5 text-sm font-medium text-slate-700">
          <span>Payment type *</span>
          <select required className={rentalInputClass} value={form.payment_type} onChange={event =>
            setForm(current => ({ ...current, payment_type: event.target.value as RentalPaymentType }))}>
            {(["down_payment", "full_payment", "partial_payment"] as const).map(type =>
              <option key={type} value={type}>{rentalPaymentTypeLabels[type]}</option>)}
          </select>
        </label>
        <div className="rounded-xl border border-teal-100 bg-teal-50/70 px-4 py-3">
          <p className="text-xs font-medium text-teal-700">Remaining balance</p>
          <p className="mt-1 text-xl font-semibold tracking-tight text-slate-950 tabular-nums">
            {formatRentalMoney(balance)}
          </p>
        </div>
        <label className="block space-y-1.5 text-sm font-medium text-slate-700">
          <span>Amount received (PHP) *</span>
          <GmeaMoneyInput
            min="0.01"
            max={balance}
            required
            value={form.amount}
            onValueChange={amount =>
              setForm((current) => ({ ...current, amount }))
            }
            className={rentalInputClass}
          />
        </label>
        <label className="block space-y-1.5 text-sm font-medium text-slate-700">
          <span>Date received *</span>
          <input
            type="date"
            required
            max={today()}
            value={form.payment_date}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                payment_date: event.target.value,
              }))
            }
            className={rentalInputClass}
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <GmeaSavedInput field="methods" label="Payment method" controlClassName={rentalInputClass} fieldClassName="space-y-1.5 text-sm font-medium text-slate-700" maxLength={100} disabled={pending} value={form.method} onChange={method => setForm(current => ({ ...current, method }))} />
          <label className="block space-y-1.5 text-sm font-medium text-slate-700">
            <span>Reference number<OptionalFieldIndicator /></span>
            <input
              aria-label="Reference number"
              maxLength={100}
              value={form.reference_number}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  reference_number: event.target.value,
                }))
              }
              className={rentalInputClass}
            />
          </label>
        </div>
        <label className="block space-y-1.5 text-sm font-medium text-slate-700">
          <span>Notes<OptionalFieldIndicator /></span>
          <textarea
            aria-label="Notes"
            maxLength={1000}
            value={form.notes}
            onChange={(event) =>
              setForm((current) => ({ ...current, notes: event.target.value }))
            }
            className={rentalInputClass + " min-h-20 py-3"}
          />
        </label>
      </div>
    </GmeaRentalsDialog>
  );
}

export default withGmeaEntrySession(GmeaRentalPaymentForm, []);
