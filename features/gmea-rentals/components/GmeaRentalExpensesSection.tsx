"use client";
import { PhoneCards } from "@/components/app/PhoneCards";
import { useMemo, useState } from "react";
import { Eye, Pencil, Plus, Trash2 } from "lucide-react-gmea";
import { useSWRConfig } from "swr";
import { markGmeaRentalExpenseViewedAction } from "@/actions/gmeaRentals";
import type { GmeaRental, RentalOperationsData, RentalExpense } from "@/features/gmea-rentals/types";
import { rentalVatBreakdown } from "@/features/gmea-rentals/utils/expenseCalculations";
import {
  formatRentalMoney,
  rentalInputClass,
  rentalPrimaryButtonClass,
} from "@/features/gmea-rentals/utils/rentalUi";
import { useGmeaRentalOperationsMutation } from "@/features/gmea-rentals/hooks/useGmeaRentalOperationsMutation";
import GmeaRentalExpenseForm from "@/features/gmea-rentals/components/GmeaRentalExpenseForm";
import GmeaRentalConfirmAction from "@/features/gmea-rentals/components/GmeaRentalConfirmAction";

export default function GmeaRentalExpensesSection({
  rental,
  operations,
  canEdit,
}: {
  rental: GmeaRental;
  operations: RentalOperationsData;
  canEdit: boolean;
}) {
  const [editor, setEditor] = useState<RentalExpense | null | undefined>();
  const [category, setCategory] = useState("");
  const { saveExpense, pending, error } =
    useGmeaRentalOperationsMutation(rental);
  const { mutate } = useSWRConfig();
  const rentalEquipmentIds = new Set(
    rental.items.map((item) => item.equipment_id),
  );
  const relevant = operations.expenses.filter(
    (expense) =>
      expense.rental_id === rental.id ||
      (!expense.rental_id &&
        !!expense.equipment_id &&
        rentalEquipmentIds.has(expense.equipment_id)) ||
      (!expense.rental_id && !expense.equipment_id),
  );
  const visible = relevant.filter(
    (expense) => !category || expense.category_id === category,
  );
  const totals = useMemo(
    () =>
      visible.reduce(
        (result, expense) => {
          const value = rentalVatBreakdown(
            expense.amount,
            expense.vat_mode,
            expense.vat_rate,
          );
          result.gross += value.gross;
          result.vat += value.vat;
          result.refunded += expense.refunded_amount;
          return result;
        },
        { gross: 0, vat: 0, refunded: 0 },
      ),
    [visible],
  );
  const categoryById = new Map(
    operations.categories.map((item) => [item.id, item.name]),
  );
  const equipmentById = new Map(
    operations.equipment.map((item) => [item.id, item.name]),
  );

  function openExpense(expense: RentalExpense) {
    setEditor(expense);
    if (!canEdit && expense.is_new) {
      void markGmeaRentalExpenseViewedAction(expense.id).then(async () => {
        await mutate("gmea-rentals:operations");
        window.dispatchEvent(new Event("gmea:rental-expense-viewed"));
      }).catch(() => undefined);
    }
  }

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-950">
            Rental expenses
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Rental, equipment, and general operational spending.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => setEditor(null)}
            className={rentalPrimaryButtonClass}
          >
            <Plus size={16} /> New expense
          </button>
        )}
      </header>
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700"
        >
          {error}
        </p>
      )}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <label className="space-y-1.5 text-sm font-medium text-slate-700">
          <span>Category</span>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className={rentalInputClass + " sm:w-64"}
          >
            <option value="">All categories</option>
            {operations.categories.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <div className="grid gap-2 sm:grid-cols-3">
          {[
            ["Total expenses", totals.gross],
            ["Input VAT", totals.vat],
            ["Refunded amount", totals.refunded],
          ].map(([label, value]) => (
            <div
              key={String(label)}
              className="min-w-44 rounded-xl border border-slate-200/70 bg-slate-50 px-4 py-3"
            >
              <p className="text-xs font-medium text-slate-500">{label}</p>
              <p className="mt-1 font-semibold text-slate-950 tabular-nums">
                {formatRentalMoney(Number(value))}
              </p>
            </div>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200" style={{ contain: "inline-size" }}>
        <PhoneCards><table className="w-full min-w-[1050px] text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
            <tr>
              {[
                "Date",
                "Description / category",
                "Scope",
                "Supplier / invoice",
                "Method",
                "Base",
                "VAT",
                "Total",
                "Refunded",
                "Actions",
              ].map((heading) => (
                <th key={heading} className="p-3">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visible.map((expense) => {
              const amount = rentalVatBreakdown(
                expense.amount,
                expense.vat_mode,
                expense.vat_rate,
              );
              const scope = expense.rental_id
                ? expense.equipment_id
                  ? "Rental + equipment"
                  : "Rental"
                : expense.equipment_id
                  ? "Equipment only"
                  : "General";
              return (
                <tr key={expense.id} className="hover:bg-slate-50/60">
                  <td className="whitespace-nowrap p-3">{expense.date}</td>
                  <td className="max-w-64 p-3">
                    <p className="font-medium text-slate-900">
                      {expense.description}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {categoryById.get(expense.category_id) ?? "Category"}
                    </p>
                    {expense.is_new && (
                      <span className="mt-1 inline-flex rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-teal-800">
                        New
                      </span>
                    )}
                    {expense.notes && (
                      <p className="mt-1 text-xs text-slate-500">
                        {expense.notes}
                      </p>
                    )}
                  </td>
                  <td className="p-3">
                    <p>{scope}</p>
                    {expense.equipment_id && (
                      <p className="mt-1 text-xs text-slate-500">
                        {equipmentById.get(expense.equipment_id)}
                      </p>
                    )}
                  </td>
                  <td className="p-3">
                    {expense.supplier || "—"}
                    <p className="mt-1 text-xs text-slate-500">
                      {expense.invoice_number}
                    </p>
                  </td>
                  <td className="p-3">{expense.method || "—"}</td>
                  <td className="p-3 tabular-nums">
                    {formatRentalMoney(amount.base)}
                  </td>
                  <td className="p-3 tabular-nums">
                    {formatRentalMoney(amount.vat)}
                  </td>
                  <td className="p-3 font-semibold tabular-nums">
                    {formatRentalMoney(amount.gross)}
                  </td>
                  <td className="p-3 tabular-nums">
                    {formatRentalMoney(expense.refunded_amount)}
                  </td>
                  <td className="p-3">
                    <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => openExpense(expense)}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold text-teal-700 hover:bg-muted"
                        >
                          {canEdit ? <Pencil size={14} /> : <Eye size={14} />}
                          {canEdit ? "Edit" : "Details"}
                        </button>
                        {canEdit && (
                        <GmeaRentalConfirmAction
                          disabled={pending}
                          label="Delete rental expense"
                          triggerLabel="Delete"
                          pendingLabel="Deleting…"
                          description={`Permanently delete ${expense.description} (${formatRentalMoney(amount.gross)})? Expense totals will be recalculated.`}
                          onConfirm={() => saveExpense(expense, { kind: "delete" })}
                          icon={<Trash2 size={14} aria-hidden="true" />}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        />
                        )}
                      </div>
                  </td>
                </tr>
              );
            })}
            {!visible.length && (
              <tr>
                <td colSpan={10} className="p-8 text-center text-slate-500">
                  No rental expenses found.
                </td>
              </tr>
            )}
          </tbody>
        </table></PhoneCards>
      </div>
      {editor !== undefined && (
        <GmeaRentalExpenseForm
          rental={rental}
          equipment={operations.equipment}
          categories={operations.categories}
          expense={editor ?? undefined}
          readOnly={!canEdit}
          onClose={() => setEditor(undefined)}
        />
      )}
    </section>
  );
}
