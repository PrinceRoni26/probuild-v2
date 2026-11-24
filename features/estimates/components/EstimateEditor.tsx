"use client";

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
  const overCeiling = editor.totalCents > ceilingCents;
  const submitBlocker = !estimate
    ? "Save the draft first"
    : editor.dirty
      ? "Save your changes first"
      : estimate.status !== "draft"
        ? "Save the revision first"
        : !hasWorkbook
          ? "Upload the Excel estimate first"
          : null;

  return (
    <div className="grid gap-4">
      {estimate?.status === "returned" && estimate.return_reason ? (
        <Notice tone="danger"><strong>Returned by the CEO:</strong> {estimate.return_reason}</Notice>
      ) : null}
      <p className="text-xs text-muted-foreground">
        Each BOQ item is a scope of work with its own quantity and unit. Its total is the sum of its detailed lines;
        the unit cost shown is that total divided by the quantity.
      </p>
      <div className="grid gap-3">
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
          {estimate ? <Button variant="ghost" onClick={editor.discard} disabled={editor.pending}>Discard draft</Button> : null}
          <Button variant="outline" onClick={editor.save} loading={editor.pending}>{editor.pending ? "Saving…" : "Save draft"}</Button>
          <Button onClick={editor.submit} loading={editor.pending} disabled={Boolean(submitBlocker)} title={submitBlocker ?? undefined}>
            Submit to CEO
          </Button>
        </div>
        {submitBlocker && estimate ? <p className="w-full text-right text-xs text-muted-foreground">{submitBlocker} to submit.</p> : null}
      </div>
    </div>
  );
}
