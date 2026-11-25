"use client";

import { rentalSections, type RentalSection } from "@/features/gmea-rentals/utils/rentalSections";
import { useRef, useState } from "react";
import { toast } from "sonner";
import useSWR from "swr";
import { useGmeaCacheRefresh } from "@/features/gmea-forms/hooks/useGmeaCacheRefresh";
import { getHistoricalRentalIncomeAction } from "@/actions/gmeaRentalIncome";
import type { RentalIncomeRecord } from "@/features/gmea-rentals/incomeTypes";
import {
  getGmeaRentalEquipmentAction,
  getGmeaRentalOperationsAction,
  getGmeaRentalsAction,
  saveGmeaRentalEquipmentAction,
} from "@/actions/gmeaRentals";
import type { GmeaRental, RentalEquipment, RentalOperationsData } from "@/features/gmea-rentals/types";
import GmeaEquipmentFormDialog, {
  blankEquipmentForm,
  type EquipmentFormState,
} from "@/features/gmea-rentals/components/GmeaEquipmentFormDialog";


import GmeaCustomerIncomeForm from "@/features/gmea-rentals/components/GmeaCustomerIncomeForm";
import GmeaRentalExpenseEntry from "@/features/gmea-rentals/components/GmeaRentalExpenseEntry";
import GmeaRentalsHeader from "@/features/gmea-rentals/components/GmeaRentalsHeader";
import RentalRecordsWorkspace from "@/features/gmea-rentals/components/RentalRecordsWorkspace";
import CeoPageHeader from "@/features/gmea-legacy/ceo-workspace/components/CeoPageHeader";

export default function GmeaRentalsPage({
  section = "income",
  equipment,
  rentals,
  canEdit,
  initialOperations,
  historicalIncome = [],
}: {
  section?: RentalSection;
  equipment: RentalEquipment[];
  rentals: GmeaRental[];
  canEdit: boolean;
  initialOperations: RentalOperationsData;
  historicalIncome?: RentalIncomeRecord[];
}) {
  const {data: historicalRows = historicalIncome, error: historicalError} = useSWR("gmea-rentals:income-history", getHistoricalRentalIncomeAction,
    {fallbackData: historicalIncome, refreshInterval: canEdit ? 0 : 30000});
  const refresh = useGmeaCacheRefresh();
  const { data: items = equipment } = useSWR(
    "gmea-rentals:equipment",
    getGmeaRentalEquipmentAction,
    {
      fallbackData: equipment,
      revalidateOnFocus: false,
      refreshInterval: canEdit ? 0 : 30000,
    },
  );
  const { data: rentalRows = rentals, error: rentalError } = useSWR(
    "gmea-rentals:list",
    getGmeaRentalsAction,
    { fallbackData: rentals, refreshInterval: canEdit ? 0 : 30000 },
  );
  const { data: operations = initialOperations, error: operationsError } = useSWR("gmea-rentals:operations", getGmeaRentalOperationsAction, {
    fallbackData: initialOperations, revalidateOnFocus: !canEdit, refreshInterval: canEdit ? 0 : 30000,
  });
  const [selected, setSelected] = useState<
    RentalEquipment | null | undefined
  >();
  const [form, setForm] = useState<EquipmentFormState>(blankEquipmentForm);
  const [error, setError] = useState("");
  const [entry, setEntry] = useState<"income" | "expense" | null>(null);
  const [pending, setPending] = useState(false), saving = useRef(false);

  function updateForm<K extends keyof EquipmentFormState>(
    key: K,
    value: EquipmentFormState[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function openEquipment(item?: RentalEquipment) {
    setError("");
    setSelected(item ?? null);
    setForm(
      item
        ? {
            code: item.code,
            name: item.name,
            equipment_type: item.equipment_type,
            plate_number: item.plate_number,
            default_rate: item.default_rate?.toString() ?? "",
            rate_unit: item.rate_unit ?? "",
            notes: item.notes,
            status: item.status,
            is_active: item.is_active,
          }
        : blankEquipmentForm(),
    );
  }

  function saveEquipment(again = false) {
    if (saving.current) return;
    saving.current = true; setPending(true); setError("");
    void (async () => {
      try {
        await saveGmeaRentalEquipmentAction(
          selected?.id ?? null,
          selected?.version ?? null,
          {
            kind: selected ? "update" : "create",
            value: {
              ...form,
              default_rate: form.default_rate
                ? Number(form.default_rate)
                : null,
              rate_unit: (form.rate_unit ||
                null) as RentalEquipment["rate_unit"],
              status: form.status as RentalEquipment["status"],
            },
          },
        );
        toast.success(selected ? "Equipment updated successfully." : "Equipment added successfully.");
        refresh(["gmea-rentals:equipment", "gmea-rentals:operations"]);
        if (again) openEquipment(); else setSelected(undefined);
      } catch (cause) {
        setError(
          cause instanceof Error ? cause.message : "Unable to save equipment.",
        );
      } finally { saving.current = false; setPending(false); }
    })();
  }

  async function deactivateEquipment(item: RentalEquipment) {
    await saveGmeaRentalEquipmentAction(item.id, item.version, { kind: "deactivate" });
    toast.success("Equipment deactivated successfully.");
    refresh(["gmea-rentals:equipment", "gmea-rentals:operations"]);
  }

  const { title, description } = rentalSections[section];

  return (
    <main className={`min-h-full ${canEdit ? "bg-white" : "bg-[#f5f6f8]"} px-4 py-5 sm:px-6 sm:py-6 lg:px-7 xl:px-8`}>
      <div className="mx-auto max-w-[1440px] space-y-4">
        {canEdit ? <GmeaRentalsHeader
          canEdit={canEdit}
          section={section}
          onAddEquipment={() => openEquipment()}
          onAddIncome={() => setEntry("income")}
          onAddExpense={() => setEntry("expense")}
        /> : <CeoPageHeader eyebrow="GMEA / Rentals" title={title} description={description} />}

        {error && selected === undefined && (
          <p
            role="alert"
            className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700"
          >
            {error}
          </p>
        )}

        {rentalError && <p role="alert" className="rounded-sm bg-rose-50 p-3 text-sm text-rose-700">Unable to refresh rental income and bookings. Reload to try again.</p>}
        {operationsError && <p role="alert" className="rounded-sm bg-rose-50 p-3 text-sm text-rose-700">Unable to refresh rental expenses. Reload to try again.</p>}
        {historicalError && <p role="alert" className="rounded-sm bg-rose-50 p-3 text-sm text-rose-700">Unable to refresh imported rental income. Reload to try again.</p>}
        <RentalRecordsWorkspace section={section} rentals={rentalRows} historicalIncome={historicalRows} equipment={items} operations={{ ...operations, equipment: items }} pending={pending}
          onEditEquipment={canEdit ? openEquipment : undefined}
          onDeactivateEquipment={canEdit ? deactivateEquipment : undefined} />
      </div>

      {selected !== undefined && (
        <GmeaEquipmentFormDialog
          equipment={selected}
          form={form}
          onChange={updateForm}
          onClose={() => setSelected(undefined)}
          onSave={saveEquipment}
          onSaveAgain={() => saveEquipment(true)}
          pending={pending}
          error={error}
        />
      )}
      {entry === "income" && <GmeaCustomerIncomeForm onClose={() => setEntry(null)} />}
      {entry === "expense" && <GmeaRentalExpenseEntry
        operations={{ ...operations, equipment: items }} onClose={() => setEntry(null)} />}
    </main>
  );
}
