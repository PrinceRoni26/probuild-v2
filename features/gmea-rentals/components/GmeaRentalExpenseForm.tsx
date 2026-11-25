"use client";
import { withGmeaEntrySession } from "@/features/gmea-forms/components/GmeaEntrySession";
import GmeaMoneyInput from "@/features/gmea-forms/components/GmeaMoneyInput";
import type { ReactNode } from "react";
import type {
  GmeaRental,
  RentalEquipment,
  RentalExpense,
  RentalExpenseCategory,
} from "@/features/gmea-rentals/types";
import { rentalInputClass } from "@/features/gmea-rentals/utils/rentalUi";
import type { RentalWeekMetadata } from "@/features/gmea-rentals/utils/rentalReportingWeeks";
import GmeaRentalWeekFields from "@/features/gmea-rentals/components/GmeaRentalWeekFields";
import GmeaRentalExpenseTotals from "@/features/gmea-rentals/components/GmeaRentalExpenseTotals";
import { useGmeaRentalExpenseForm, type Scope } from "@/features/gmea-rentals/hooks/useGmeaRentalExpenseForm";
import GmeaRentalsDialog from "@/features/gmea-rentals/components/GmeaRentalsDialog";
import GmeaSavedInput from "@/features/gmea-inputs/components/GmeaSavedInput";
import OptionalFieldIndicator from "@/features/gmea-legacy/workspace/OptionalFieldIndicator";
import Field from "@/features/gmea-inputs/components/GmeaField";


function GmeaRentalExpenseForm({
  rental,
  incomeRecordId,
  leadingContent,
  allowReportingCutoff = false,
  equipment,
  categories,
  expense,
  weekContext,
  lockWeekDates = false,
  readOnly = false,
  onClose,
  onSaved,
}: {
  rental?: GmeaRental;
  incomeRecordId?: string;
  leadingContent?: ReactNode;
  allowReportingCutoff?: boolean;
  equipment: RentalEquipment[];
  categories: RentalExpenseCategory[];
  expense?: RentalExpense;
  weekContext?: RentalWeekMetadata;
  lockWeekDates?: boolean;
  readOnly?: boolean;
  onClose: () => void;
  onSaved?: (week: RentalWeekMetadata) => void;
}) {
  const { week, scope, form, choices, totals, pending, error, set, changeScope, changeWeek, toggleReportingCutoff, submit } = useGmeaRentalExpenseForm({ rental, incomeRecordId, equipment, categories, expense, weekContext, onClose, onSaved });
  return (
    <GmeaRentalsDialog
      title={readOnly ? "Rental expense details" : expense ? "Edit rental expense" : "New rental expense"}
      description={week ? "Record this cutoff’s dated equipment, cash advance, or salary expense." : "Record Rentals operational spending and VAT treatment."}
      onClose={onClose}
      onSave={submit}
      pending={pending}
      error={error}
      saveLabel={expense ? "Save changes" : "Add expense"}
      readOnly={readOnly}
      wide
    >
      {leadingContent}
      <fieldset disabled={readOnly} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {allowReportingCutoff && !weekContext && <label className="flex items-center gap-2 text-sm sm:col-span-2 lg:col-span-3">
          <input type="checkbox" checked={!!week} onChange={event => toggleReportingCutoff(event.target.checked)} />Add workbook reporting cutoff<OptionalFieldIndicator />
        </label>}
        {week && <GmeaRentalWeekFields week={week} existing={!!expense || lockWeekDates} onChange={changeWeek} />}
        {!incomeRecordId && <Field label="Expense scope *">
          <select
            value={scope}
            onChange={(event) => changeScope(event.target.value as Scope)}
            className={rentalInputClass}
          >
            {(rental || expense?.rental_id) && <option value="rental">This rental</option>}
            <option value="equipment">Equipment only</option>
            <option value="general">General Rentals operations</option>
          </select>
        </Field>}
        {scope !== "general" && (
          <Field
            label={
              scope === "equipment"
                ? "Related equipment *"
                : week?.section === "equipment" ? "Related equipment *" : "Related equipment"
            }
          >
            <select
              value={form.equipment_id}
              onChange={(event) => set("equipment_id", event.target.value)}
              className={rentalInputClass}
            >
              <option value="">
                {scope === "rental"
                  ? "No specific equipment"
                  : "Select equipment"}
              </option>
              {choices.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} — {item.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Date *">
          <input
            type="date"
            min={week?.start}
            max={week?.end}
            value={form.date}
            onChange={(event) => set("date", event.target.value)}
            className={rentalInputClass}
          />
        </Field>
        <Field label="Category *">
          <select
            value={form.category_id}
            onChange={(event) => set("category_id", event.target.value)}
            className={rentalInputClass}
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Description *">
            <input
              maxLength={1000}
              value={form.description}
              onChange={(event) => set("description", event.target.value)}
              className={rentalInputClass}
            />
          </Field>
        </div>
        <GmeaSavedInput field="suppliers" label={week && week.section !== "equipment" ? "Supplier / payee *" : "Supplier / payee"} required={!!week && week.section !== "equipment"} controlClassName={rentalInputClass} fieldClassName="space-y-1.5 text-sm font-medium text-slate-700" maxLength={200} readOnly={readOnly} disabled={pending} value={form.supplier} onChange={value => set("supplier", value)} />
        <GmeaSavedInput field="methods" label="Payment method" controlClassName={rentalInputClass} fieldClassName="space-y-1.5 text-sm font-medium text-slate-700" maxLength={100} readOnly={readOnly} disabled={pending} value={form.method} onChange={value => set("method", value)} />
        <Field label="OR / invoice number">
          <input
            maxLength={100}
            value={form.invoice_number}
            onChange={(event) => set("invoice_number", event.target.value)}
            className={rentalInputClass}
          />
        </Field>
        <Field label="VAT treatment *">
          <select
            value={form.vat_mode}
            onChange={(event) =>
              set("vat_mode", event.target.value)
            }
            className={rentalInputClass}
          >
            <option value="off">No VAT</option>
            <option value="inclusive">VAT included</option>
            <option value="exclusive">Add 12%</option>
          </select>
        </Field>
        <Field label="Amount *">
          <GmeaMoneyInput
            min="0.01"
            max={1e10}
            value={form.amount}
            onValueChange={value => set("amount", value)}
            className={rentalInputClass}
          />
        </Field>
        <Field label="Refunded amount">
          <GmeaMoneyInput
            min="0"
            max={1e10}
            value={form.refunded_amount}
            onValueChange={value => set("refunded_amount", value)}
            className={rentalInputClass}
          />
        </Field>
        <GmeaRentalExpenseTotals totals={totals} />
        <div className="sm:col-span-2 lg:col-span-3">
          <Field label="Notes">
            <textarea
              maxLength={1000}
              value={form.notes}
              onChange={(event) => set("notes", event.target.value)}
              className={rentalInputClass + " min-h-20 py-3"}
            />
          </Field>
        </div>
      </fieldset>
    </GmeaRentalsDialog>
  );
}

export default withGmeaEntrySession(GmeaRentalExpenseForm, ["expense"]);
