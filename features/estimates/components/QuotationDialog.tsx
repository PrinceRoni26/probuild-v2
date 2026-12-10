"use client";

import { cn } from "@/lib/utils";
import { Download, FileDown } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { TourSlot } from "@/features/tutorial/components/TourSlot";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NumberedListField } from "@/features/estimates/components/NumberedListField";
import type { EstimateEditorApi } from "@/features/estimates/hooks/useEstimateEditor";

// The dialog footer is grey (bg-muted), so the outline buttons' grey hover made them vanish. Here they stay
// white with a light border, and hover shows a teal border and text instead.
const FOOTER_OUTLINE = "border-border bg-card hover:border-primary/50 hover:bg-card hover:text-primary";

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
        <TourSlot id="quote-dialog" className="shrink-0 border-b px-5 py-3" />

        <div className="grid min-h-0 flex-1 content-start gap-6 overflow-y-auto overscroll-contain px-5 py-4">
          <NumberedListField label="Exclusions" addLabel="Add exclusion" placeholder="e.g. Glass works (materials and labor)"
            value={quote.exclusions} onChange={(exclusions) => editor.setQuote({ exclusions })} />
          <NumberedListField label="Terms and conditions" addLabel="Add term" placeholder="e.g. Price validity: 90 days"
            value={quote.terms} onChange={(terms) => editor.setQuote({ terms })} />
        </div>

        <DialogFooter className="static mx-0 mt-0 grid shrink-0 grid-cols-1 px-5 py-3 sm:mx-0 sm:grid-cols-2 sm:px-5 sm:py-3">
          {pdfHref ? (
            <>
              {/* Previews on the left (outline), downloads on the right (teal); DE row, then BOQ row. */}
              <a href={`${pdfHref}&detailed=1`} target="_blank" rel="noopener" className={cn(buttonVariants({ variant: "outline" }), FOOTER_OUTLINE)}><FileDown /> Preview DE PDF</a>
              <a href={`${pdfHref}&detailed=1&download=1`} download className={buttonVariants()}><Download /> Download DE PDF</a>
              <a href={pdfHref} target="_blank" rel="noopener" className={cn(buttonVariants({ variant: "outline" }), FOOTER_OUTLINE)}><FileDown /> Preview BOQ PDF</a>
              <a href={`${pdfHref}&download=1`} download className={buttonVariants()}><Download /> Download BOQ PDF</a>
            </>
          ) : (
            <Button type="button" disabled className="sm:col-span-2" loading={editor.saveState === "saving" || editor.saveState === "pending"}>
              {editor.saveState === "incomplete" ? "Fill in every quantity, unit cost and % first"
                : editor.saveState === "error" ? "Couldn't save · close and retry" : "Saving…"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
