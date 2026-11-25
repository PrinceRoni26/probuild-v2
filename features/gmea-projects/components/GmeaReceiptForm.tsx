"use client";
import { withGmeaEntrySession } from "@/features/gmea-forms/components/GmeaEntrySession";

import { useState } from "react";
import type { ContractPaymentTerm, GmeaProject } from "@/features/gmea-projects/types";
import { formatMoney, paymentTermSummary } from "@/features/gmea-projects/utils/gmeaCalculations";
import { today, inputClass } from "@/features/gmea-projects/utils/gmeaConstants";
import { useGmeaMutation } from "@/features/gmea-projects/hooks/useGmeaMutation";
import GmeaDialog from "@/features/gmea-projects/components/GmeaDialog";
import { MoneyField, TextField } from "@/features/gmea-projects/components/GmeaFields";
import GmeaSavedInput from "@/features/gmea-inputs/components/GmeaSavedInput";

function GmeaReceiptForm({
  project,
  term,
  onClose,
}: {
  project: GmeaProject;
  term: ContractPaymentTerm;
  onClose: () => void;
}) {
  const balance = paymentTermSummary(term).balance;
  const [form, setForm] = useState({
    id: crypto.randomUUID(),
    term_id: term.id,
    amount: balance,
    received_date: today(),
    method: "",
    reference_number: "",
    notes: "",
  });
  const save = useGmeaMutation(project);

  return (
    <GmeaDialog
      title="Record payment"
      description={term.description}
      onClose={onClose}
      onSave={() => save({ kind: "record_receipt", value: form })}
      saveLabel="Record payment"
      compact
    >
      <div className="rounded-xl border border-teal-100 bg-teal-50/70 px-4 py-3">
        <p className="text-xs font-medium text-teal-700">Remaining balance</p>
        <p className="mt-1 text-xl font-semibold tracking-tight text-slate-950 tabular-nums">
          {formatMoney(balance)}
        </p>
      </div>
      <MoneyField
        label="Paid amount (PHP) *"
        required
        max={balance}
        value={form.amount}
        onValueChange={(amount) => setForm((current) => ({ ...current, amount }))}
      />
      <TextField
        label="Collected date *"
        type="date"
        required
        max={today()}
        value={form.received_date}
        onChange={(event) => setForm((current) => ({ ...current, received_date: event.target.value }))}
      />
      <GmeaSavedInput field="methods" label="Payment method" controlClassName={inputClass} fieldClassName="space-y-1.5 text-sm font-medium text-slate-700" maxLength={100} value={form.method} onChange={method => setForm(current => ({ ...current, method }))} />
      <TextField
        label="Reference or note (optional)"
        maxLength={1000}
        placeholder="Cheque number, bank reference, or short note"
        value={form.notes}
        onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
      />
    </GmeaDialog>
  );
}

export default withGmeaEntrySession(GmeaReceiptForm, []);
