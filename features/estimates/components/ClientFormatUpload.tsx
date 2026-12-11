"use client";

import { FileSpreadsheet } from "lucide-react";
import { Notice } from "@/components/app/PageHeader";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/app/FormField";
import { ClientBoqMapStep, SELECT } from "@/features/estimates/components/ClientBoqMapStep";
import type { ClientFormatState } from "@/features/estimates/hooks/useClientFormat";

/**
 * "Upload new format" (D-150): choose the client's Excel, name the format, and check what Probuild
 * found. Saving is the dialog's footer button.
 */
export function ClientFormatUpload({ state }: { state: ClientFormatState }) {
  return (
    <div className="grid gap-4">
      {state.error ? <Notice tone="danger">{state.error}</Notice> : null}
      {!state.grid ? (
        <label className="grid cursor-pointer place-items-center gap-2 rounded-lg border-2 border-dashed px-4 py-10 text-center hover:border-primary/50">
          <FileSpreadsheet className="size-8 text-muted-foreground" aria-hidden />
          <span className="font-medium">{state.reading ? "Reading the file…" : "Choose the client's Excel file (.xlsx)"}</span>
          <span className="text-xs text-muted-foreground">e.g. the RFQ they sent for this project</span>
          <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only"
            disabled={state.reading} onChange={(e) => { const file = e.target.files?.[0]; if (file) void state.read(file); }} />
        </label>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <FileSpreadsheet className="size-4 text-muted-foreground" aria-hidden />
            <span className="font-medium">{state.file?.name}</span>
            {state.sheets.length > 1 ? (
              <select aria-label="Sheet" className={`${SELECT} ml-auto w-auto`} value={state.grid.sheet}
                disabled={state.reading} onChange={(e) => state.file && void state.read(state.file, e.target.value)}>
                {state.sheets.map((sheet) => <option key={sheet}>{sheet}</option>)}
              </select>
            ) : null}
          </div>
          <FormField label="Format name" htmlFor="cf-name" hint="Shown in the format list, e.g. Limketkai">
            <Input id="cf-name" maxLength={120} value={state.name} onChange={(e) => state.setName(e.target.value)} />
          </FormField>
          <ClientBoqMapStep state={state} />
          {state.problem ? <Notice tone="warning">{state.problem}</Notice> : null}
        </>
      )}
    </div>
  );
}
