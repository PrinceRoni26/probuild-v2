"use client";

import { Download, FileDown } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NumberedListField } from "@/features/estimates/components/NumberedListField";
import type { EstimateEditorApi } from "@/features/estimates/hooks/useEstimateEditor";

/**
 * "Generate PDF" (D-060, D-074): only the notes printed on the quotation, exclusions and terms,
 * both open. Pricing has its own dialog. Changes autosave with the estimate.
 */
export function QuotationDialog({
  editor, pdfHref, onClose,
}: {
  editor: EstimateEditorApi;
  /** Link to the PDF once everything is saved; null while saving or when a value is missing. */
  pdfHref: string | null;
  onClose: () => void;
}) {
  const { quote } = editor;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[88dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl sm:p-0">
        <DialogHeader className="shrink-0 border-b px-5 pt-4 pb-3 pr-14">
          <DialogTitle>Generate quotation PDF</DialogTitle>
          <DialogDescription>Check the exclusions and terms printed on the quotation.</DialogDescription>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 content-start gap-6 overflow-y-auto overscroll-contain px-5 py-4">
          <NumberedListField label="Exclusions" addLabel="Add exclusion" placeholder="e.g. Glass works (materials and labor)"
            value={quote.exclusions} onChange={(exclusions) => editor.setQuote({ exclusions })} />
          <NumberedListField label="Terms and conditions" addLabel="Add term" placeholder="e.g. Price validity: 90 days"
            value={quote.terms} onChange={(terms) => editor.setQuote({ terms })} />
        </div>

        <DialogFooter className="static mx-0 mt-0 shrink-0 px-5 py-3 sm:mx-0 sm:px-5 sm:py-3">
          <Button type="button" variant="outline" onClick={onClose}>Close</Button>
          {pdfHref ? (
            <>
              <a href={`${pdfHref}&download=1`} download className={buttonVariants({ variant: "outline" })}><Download /> Download PDF</a>
              <a href={pdfHref} target="_blank" rel="noopener" onClick={onClose} className={buttonVariants()}><FileDown /> Open PDF</a>
            </>
          ) : (
            <Button type="button" disabled loading={editor.saveState === "saving" || editor.saveState === "pending"}>
              {editor.saveState === "incomplete" ? "Fill in every quantity, unit cost and % first"
                : editor.saveState === "error" ? "Couldn't save · close and retry" : "Saving…"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
