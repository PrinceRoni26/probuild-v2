"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { getEstimateFileUrlAction, removeEstimateFileAction, uploadEstimateFileAction } from "@/actions/estimates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/app/PageHeader";
import { useRunAction } from "@/components/app/useRunAction";
import { useConfirm } from "@/components/app/useConfirm";
import { useDraftSaverRef } from "@/features/estimates/components/EstimateDraftSaver";
import { flagField } from "@/lib/fieldErrors";
import { formatDateTime } from "@/lib/dates";
import { formatPeso, formatPesoValue, toCents } from "@/lib/money";
import { WorkbookPreviewDialog } from "@/features/estimates/components/WorkbookPreviewDialog";
import type { EstimateFileRow, EstimateFileKind } from "@/types/app";

/** Difference of ₱1 or less counts as a match (spreadsheet rounding). */
function TotalCheck({ workbook, systemTotalCents }: { workbook: EstimateFileRow; systemTotalCents: number }) {
  if (workbook.detected_total === null) {
    return <Notice tone="warning">Couldn&apos;t find a total row in the workbook. Check the total by eye.</Notice>;
  }
  const diff = toCents(workbook.detected_total) - systemTotalCents;
  if (Math.abs(diff) <= 100) {
    return <Notice>Workbook total {formatPesoValue(workbook.detected_total)} matches the system total.</Notice>;
  }
  return (
    <Notice tone="warning">
      Workbook total {formatPesoValue(workbook.detected_total)} differs from the system total {formatPeso(systemTotalCents)} by{" "}
      {formatPeso(Math.abs(diff))}. Found on: {workbook.total_label}
    </Notice>
  );
}

export function EstimateFilesPanel({
  estimateId, files, canEdit, systemTotalCents,
}: {
  /** Null while the estimate has never been saved. */
  estimateId: string | null;
  files: EstimateFileRow[];
  canEdit: boolean;
  systemTotalCents: number;
}) {
  const [previewId, setPreviewId] = useState<string | null>(null);
  const { pending, run, isRunning } = useRunAction();
  const { confirm, confirmDialog } = useConfirm();
  const workbookInput = useRef<HTMLInputElement>(null);
  const quoteInput = useRef<HTMLInputElement>(null);
  const workbook = files.find((file) => file.kind === "workbook");
  const quotes = files.filter((file) => file.kind !== "workbook");

  const draftSaverRef = useDraftSaverRef();

  async function upload(kind: EstimateFileKind, input: HTMLInputElement | null) {
    const file = input?.files?.[0];
    if (!file) {
      if (input) flagField(input.id, kind === "workbook" ? "Choose the Excel estimate (.xlsx) first, then press Upload." : "Choose the quote file first, then press Attach quote.");
      return;
    }
    // No draft yet: save it first (with the usual checks), then upload to it (D-052).
    const targetId = estimateId ?? (await draftSaverRef?.current?.()) ?? null;
    if (!targetId) return;
    const data = new FormData();
    data.set("estimateId", targetId);
    data.set("kind", kind);
    data.set("file", file);
    run(() => uploadEstimateFileAction(data), { success: kind === "workbook" ? "Excel estimate uploaded." : "Quote uploaded.", key: kind })
      .then(() => { if (input) input.value = ""; });
  }

  async function download(file: EstimateFileRow) {
    const result = await getEstimateFileUrlAction(file.id);
    if (!result.ok) toast.error(result.error);
    else window.open(result.data, "_blank", "noopener");
  }

  const fileRow = (file: EstimateFileRow) => (
    <li key={file.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
      <div className="min-w-0">
        <p className="truncate font-medium">{file.file_name}</p>
        <p className="text-xs text-muted-foreground">Uploaded {formatDateTime(file.created_at)}</p>
      </div>
      <div className="flex gap-1">
        {file.mime_type.includes("spreadsheet") ? <Button size="sm" variant="outline" onClick={() => setPreviewId(file.id)}>View</Button> : null}
        <Button size="sm" variant="ghost" onClick={() => download(file)}>Download</Button>
        {canEdit ? (
          <Button size="sm" variant="ghost" loading={isRunning(`remove:${file.id}`)} disabled={pending}
            onClick={async () => (await confirm({ title: `Remove ${file.file_name}?`, confirmLabel: "Remove", destructive: true })) && run(() => removeEstimateFileAction(file.id), { success: "File removed.", key: `remove:${file.id}` })}>
            Remove
          </Button>
        ) : null}
      </div>
    </li>
  );

  return (
    <section className="grid gap-3 rounded-xl border bg-card p-4 shadow-xs">
      <div>
        <h3 className="font-semibold">Excel estimate and quotes</h3>
        <p className="text-xs text-muted-foreground">The Excel estimate is required before submitting. Subcontractor quotes back the lump-sum lines.</p>
      </div>
      {!estimateId && canEdit ? <Notice>Uploading saves your draft first.</Notice> : null}

      <div className="grid gap-1">
        <p className="text-sm font-medium">Excel estimate (.xlsx)</p>
        {workbook ? <ul>{fileRow(workbook)}</ul> : <p className="text-sm text-muted-foreground">Not uploaded yet.</p>}
        {workbook ? <TotalCheck workbook={workbook} systemTotalCents={systemTotalCents} /> : null}
        {canEdit ? (
          <>
          <div className="flex flex-wrap items-center gap-2">
            <Input ref={workbookInput} id="estimate-workbook-file" type="file" accept=".xlsx" className="max-w-xs" aria-label="Excel estimate file" />
            <Button size="sm" loading={isRunning("workbook")} disabled={pending} onClick={() => upload("workbook", workbookInput.current)}>
              {workbook ? "Replace" : "Upload"}
            </Button>
          </div>
          <p id="estimate-workbook-file-error" aria-live="polite" className="text-xs font-medium text-danger empty:hidden" />
          </>
        ) : null}
      </div>

      <div className="grid gap-1">
        <p className="text-sm font-medium">Subcontractor quotes</p>
        {quotes.length ? <ul className="divide-y">{quotes.map(fileRow)}</ul> : <p className="text-sm text-muted-foreground">None attached.</p>}
        {canEdit ? (
          <>
          <div className="flex flex-wrap items-center gap-2">
            <Input ref={quoteInput} id="estimate-quote-file" type="file" accept=".pdf,.png,.jpg,.jpeg,.xlsx" className="max-w-xs" aria-label="Subcontractor quote file" />
            <Button size="sm" variant="outline" loading={isRunning("subcontract_quote")} disabled={pending} onClick={() => upload("subcontract_quote", quoteInput.current)}>Attach quote</Button>
          </div>
          <p id="estimate-quote-file-error" aria-live="polite" className="text-xs font-medium text-danger empty:hidden" />
          </>
        ) : null}
      </div>
      {previewId ? <WorkbookPreviewDialog fileId={previewId} onClose={() => setPreviewId(null)} /> : null}
      {confirmDialog}
    </section>
  );
}
