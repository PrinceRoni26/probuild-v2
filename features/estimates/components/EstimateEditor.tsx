"use client";

import { useEffect, useRef } from "react";
import { useDraftSaverRef } from "@/features/estimates/components/EstimateDraftSaver";
import { toast } from "sonner";
import { flagField, validateFields } from "@/lib/fieldErrors";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/app/FormField";
import { Notice } from "@/components/app/PageHeader";
import { formatPeso } from "@/lib/money";
import { BoqItemEditor } from "@/features/estimates/components/BoqItemEditor";
import { useEstimateEditor } from "@/features/estimates/hooks/useEstimateEditor";
import type { CatalogItemRow } from "@/types/app";
import type { EstimateWithItems } from "@/features/projects/server/getProjectWorkspace";

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

export function EstimateEditor({
  projectId, estimate, seed, catalog, ceilingCents, hasWorkbook,
}: {
  projectId: string;
  /** The open draft/returned estimate, or null to start a new one. */
  estimate: EstimateWithItems | null;
  /** BOQ to start from when revising the approved estimate. */
  seed: EstimateWithItems | null;
  catalog: CatalogItemRow[];
  ceilingCents: number;
  hasWorkbook: boolean;
}) {
  const editor = useEstimateEditor(projectId, estimate, seed);
  // Every BOQ and line field is checked before saving (D-050).
  const boqRef = useRef<HTMLDivElement>(null);
  // The files panel can ask for a checked save before the first Excel upload.
  const draftSaverRef = useDraftSaverRef();
  useEffect(() => {
    if (!draftSaverRef) return;
    draftSaverRef.current = async () => (validateFields(boqRef.current) ? editor.save() : null);
    return () => { draftSaverRef.current = null; };
  });
  const overCeiling = editor.totalCents > ceilingCents;
  // What still stops a submit, said plainly with the reason (D-050). The CEO reviews the
  // saved version, and the Excel workbook's grand total is checked against it (D-016).
  const submitBlocker: { short: string; message: string; target: "save" | "workbook" } | null = !estimate
    ? { short: "Save the draft first", message: "Save the draft first. Submit sends the saved estimate to the CEO.", target: "save" }
    : editor.dirty
      ? { short: "Save your changes first", message: "You have unsaved changes. Save the draft first, so the CEO gets this version.", target: "save" }
      : estimate.status !== "draft"
        ? { short: "Save the revision first", message: "Save the revision first. Submit sends the saved estimate to the CEO.", target: "save" }
        : !hasWorkbook
          ? {
              short: "Upload the Excel estimate first",
              message: "Upload the Excel estimate (.xlsx) before submitting. The CEO checks its grand total against this estimate.",
              target: "workbook",
            }
          : null;
  const saveButton = useRef<HTMLButtonElement>(null);

  function trySubmit() {
    if (!submitBlocker) return editor.submit();
    if (submitBlocker.target === "workbook") {
      flagField("estimate-workbook-file", submitBlocker.message);
      document.getElementById("estimate-workbook-file")?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    toast.error(submitBlocker.message, { id: "form-validation" });
    saveButton.current?.focus();
  }

  return (
    <div className="grid gap-4">
      {estimate?.status === "returned" && estimate.return_reason ? (
        <Notice tone="danger"><strong>Returned by the CEO:</strong> {estimate.return_reason}</Notice>
      ) : null}
      <p className="text-xs text-muted-foreground">
        Each BOQ item is a scope of work with its own quantity and unit. Its total is the sum of its detailed lines;
        the unit cost shown is that total divided by the quantity.
      </p>
      <div ref={boqRef} className="grid gap-3">
        {editor.boq.map((item, index) => (
          <BoqItemEditor key={item.key} item={item} editor={editor} catalog={catalog}
            isFirst={index === 0} isLast={index === editor.boq.length - 1} />
        ))}
        <Button type="button" variant="outline" onClick={editor.addItem} className="justify-self-start">
          <Plus /> Add BOQ item
        </Button>
      </div>
      <FormField label="Notes for the CEO (optional)" htmlFor="estimate-notes">
        <Textarea id="estimate-notes" value={editor.notes} maxLength={2000} onChange={(e) => editor.setNotes(e.target.value)} />
      </FormField>
      <div className="sticky bottom-2 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background/95 p-3 shadow-sm backdrop-blur">
        <div>
          <p className="text-xs text-muted-foreground">Estimate total (cost)</p>
          <p className={`text-lg font-semibold tabular-nums ${overCeiling ? "text-danger" : ""}`}>{formatPeso(editor.totalCents)}</p>
          {overCeiling ? <p className="text-xs text-danger">Above the budget ceiling of {formatPeso(ceilingCents)}.</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {estimate ? <Button variant="ghost" onClick={editor.discard} loading={editor.isRunning("discard")} disabled={editor.pending}>Discard draft</Button> : null}
          <Button ref={saveButton} variant="outline" onClick={() => validateFields(boqRef.current) && editor.save()} loading={editor.isRunning("save")} disabled={editor.pending}>{editor.isRunning("save") ? "Saving…" : "Save draft"}</Button>
          <Button onClick={trySubmit} loading={editor.isRunning("submit")} disabled={editor.pending}
            aria-describedby={submitBlocker ? "submit-blocker" : undefined}>
            Submit to CEO
          </Button>
        </div>
        {submitBlocker ? (
          <div id="submit-blocker" className="w-full sm:flex sm:justify-end">
            <Notice tone="warning">Before you can submit: {lowerFirst(submitBlocker.short)}.</Notice>
          </div>
        ) : null}
      </div>
      {editor.confirmDialog}
    </div>
  );
}
