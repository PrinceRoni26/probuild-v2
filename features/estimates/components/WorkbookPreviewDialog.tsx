"use client";

import { useEffect, useState } from "react";
import { previewEstimateWorkbookAction } from "@/actions/estimates";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Notice } from "@/components/app/PageHeader";
import { cn } from "@/lib/utils";

type Preview = { fileName: string; sheets: { name: string; rows: string[][]; truncated: boolean }[] };

export function WorkbookPreviewDialog({ fileId, onClose }: { fileId: string; onClose: () => void }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sheetIndex, setSheetIndex] = useState(0);

  useEffect(() => {
    let cancelled = false;
    previewEstimateWorkbookAction(fileId).then((result) => {
      if (cancelled) return;
      if (result.ok) setPreview(result.data);
      else setError(result.error);
    });
    return () => {
      cancelled = true;
    };
  }, [fileId]);

  const sheet = preview?.sheets[sheetIndex];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-hidden sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>{preview?.fileName ?? "Opening workbook…"}</DialogTitle>
        </DialogHeader>
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {preview ? (
          <div className="grid min-h-0 gap-2">
            <div className="flex flex-wrap gap-1">
              {preview.sheets.map((entry, index) => (
                <button key={entry.name} type="button" onClick={() => setSheetIndex(index)}
                  className={cn("rounded-md px-2 py-1 text-xs", index === sheetIndex ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-muted/70")}>
                  {entry.name}
                </button>
              ))}
            </div>
            <div className="max-h-[65vh] overflow-auto rounded-md border" style={{ contain: "inline-size" }}>
              <table className="text-xs">
                <tbody>
                  {sheet?.rows.map((row, r) => (
                    <tr key={r} className="border-b last:border-0">
                      <td className="sticky left-0 bg-muted px-2 text-muted-foreground">{r + 1}</td>
                      {row.map((cell, c) => (
                        <td key={c} className="max-w-64 truncate border-l px-2 py-1 whitespace-nowrap" title={cell}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {sheet?.truncated ? <p className="text-xs text-muted-foreground">Showing the first 300 rows and 20 columns. Download for the full sheet.</p> : null}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
