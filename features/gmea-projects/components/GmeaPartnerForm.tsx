"use client";
import { withGmeaEntrySession } from "@/features/gmea-forms/components/GmeaEntrySession";
import { useState } from "react";
import type { GmeaProject } from "@/features/gmea-projects/types";
import { secondaryClass } from "@/features/gmea-projects/utils/gmeaConstants";
import { sumMoney } from "@/features/gmea-projects/utils/gmeaCalculations";
import { useGmeaMutation } from "@/features/gmea-projects/hooks/useGmeaMutation";
import GmeaDialog from "@/features/gmea-projects/components/GmeaDialog";
import { TextField } from "@/features/gmea-projects/components/GmeaFields";

function GmeaPartnerForm({
  project,
  onClose,
}: {
  project: GmeaProject;
  onClose: () => void;
}) {
  const [rows, setRows] = useState(() =>
    project.partners.map((partner) => ({ ...partner })),
  );
  const save = useGmeaMutation(project);
  let total: number | null = null;
  try {
    total = sumMoney(rows.map((row) => row.percentage));
  } catch {
    // Keep invalid input editable until the user saves.
  }
  return (
    <GmeaDialog
      title="Profit sharing partners"
      description="Percentages must total 100%."
      onClose={onClose}
      onSave={() => save({ kind: "partners", value: rows })}
    >
      {rows.map((row, index) => (
        <div
          key={row.id}
          className="grid items-end gap-3 sm:grid-cols-[1fr_140px_auto]"
        >
          <TextField
            label="Partner name *"
            required
            value={row.name}
            maxLength={200}
            onChange={(event) =>
              setRows(
                rows.map((item, itemIndex) =>
                  itemIndex === index
                    ? { ...item, name: event.target.value }
                    : item,
                ),
              )
            }
          />
          <TextField
            label="Share (%) *"
            data-validation-message={total === 100 ? undefined : "Partner shares must total 100%."}
            required
            type="number"
            min="0"
            max="100"
            step="0.01"
            value={row.percentage}
            onChange={(event) =>
              setRows(
                rows.map((item, itemIndex) =>
                  itemIndex === index
                    ? { ...item, percentage: Number(event.target.value) }
                    : item,
                ),
              )
            }
          />
          <button
            type="button"
            className={secondaryClass + " text-rose-700"}
            onClick={() =>
              setRows(rows.filter((_, itemIndex) => itemIndex !== index))
            }
          >
            Remove
          </button>
        </div>
      ))}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          className={secondaryClass}
          onClick={() =>
            setRows([
              ...rows,
              { id: crypto.randomUUID(), name: "", percentage: 0 },
            ])
          }
        >
          Add partner
        </button>
        <strong className="text-sm">Total: {total ?? "Invalid"}%</strong>
      </div>
    </GmeaDialog>
  );
}

export default withGmeaEntrySession(GmeaPartnerForm);
