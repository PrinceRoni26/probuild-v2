"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight, Download, FileDown, FileSpreadsheet, FileText, Plus, Trash2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/app/FormField";
import { NumberedListField } from "@/features/estimates/components/NumberedListField";
import { ClientFormatUpload } from "@/features/estimates/components/ClientFormatUpload";
import { useClientFormat, type FormatProject } from "@/features/estimates/hooks/useClientFormat";
import { useClientFormats } from "@/features/estimates/hooks/useClientFormats";
import { suggestDetails } from "@/features/estimates/utils/clientBoq/layout";
import type { ClientFormat } from "@/actions/clientBoq";
import type { EstimateEditorApi } from "@/features/estimates/hooks/useEstimateEditor";

// The dialog footer is grey (bg-muted), so the outline buttons' grey hover made them vanish. Here they stay
// white with a light border, and hover shows a teal border and text instead.
const FOOTER_OUTLINE = "border-border bg-card hover:border-primary/50 hover:bg-card hover:text-primary";
const OUTLINE = cn(buttonVariants({ variant: "outline" }), FOOTER_OUTLINE);
const CARD = "flex w-full items-start gap-3 rounded-lg border bg-card p-4 text-left transition-colors hover:border-primary/50 hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

type Step = "choose" | "prodisenyo" | "client" | "upload";

/**
 * "Generate PDF" in steps (D-060, D-150). First the format: Prodisenyo (exclusions and terms, then
 * the BOQ and DE PDFs), a saved client format (its details for this project, then PDF or Excel),
 * or "Upload new format". Saved formats can be deleted. Changes autosave with the estimate.
 */
export function QuotationDialog({
  editor, pdfHref, clientBase, project, preparedByName, onClose,
}: {
  editor: EstimateEditorApi;
  /** Link to the PDF once everything is saved; null while saving or when a value is missing. */
  pdfHref: string | null;
  /** Start of the client-format download link once saved; null until then. */
  clientBase: string | null;
  project: FormatProject;
  preparedByName: string | null;
  onClose: () => void;
}) {
  const [step, setStep] = useState<Step>("choose");
  const [chosen, setChosen] = useState<ClientFormat | null>(null);
  const [values, setValues] = useState<string[]>([]);
  const [confirming, setConfirming] = useState<string | null>(null);
  const saved = useClientFormats();
  const upload = useClientFormat();
  const { quote } = editor;

  function choose(format: ClientFormat) {
    setChosen(format);
    setValues(suggestDetails(format.layout.details ?? [], project).map((detail) => detail.value));
    setStep("client");
  }
  const clientHref = clientBase && chosen
    ? `${clientBase}&clientFormat=${chosen.id}&details=${encodeURIComponent(JSON.stringify(values))}`
    : null;
  const title = step === "choose" ? "Generate PDF" : step === "prodisenyo" ? "Prodisenyo format" : step === "upload" ? "Upload new format" : chosen?.name ?? "Client format";
  const description = step === "choose" ? "Choose the format of the BOQ."
    : step === "prodisenyo" ? "Check the exclusions and terms printed on the quotation."
    : step === "upload" ? "Upload a client's own Excel once. It is saved and offered for every estimate."
    : "Your BOQ in this client's layout. Check the details printed on it.";
  const waiting = (
    <Button type="button" disabled className="sm:col-span-2" loading={editor.saveState === "saving" || editor.saveState === "pending"}>
      {editor.saveState === "incomplete" ? "Fill in every quantity, unit cost and % first"
        : editor.saveState === "error" ? "Couldn't save · close and retry" : "Saving…"}
    </Button>
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[88dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl sm:p-0">
        <DialogHeader className="shrink-0 border-b px-5 pt-4 pb-3 pr-14">
          {step !== "choose" ? (
            <Button type="button" variant="ghost" size="sm" className="-ml-2 mb-1 w-fit self-start text-muted-foreground"
              onClick={() => { setStep("choose"); upload.reset(); }}>
              <ChevronLeft /> Back to formats
            </Button>
          ) : null}
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto overscroll-contain px-5 py-4">
          {step === "choose" ? (
            <>
              <button type="button" className={CARD} onClick={() => setStep("prodisenyo")}>
                <FileText className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                <span className="grid gap-0.5">
                  <span className="font-medium">Prodisenyo format</span>
                  <span className="text-sm text-muted-foreground">BOQ and DE PDFs on the Prodisenyo letterhead, with exclusions and terms.</span>
                </span>
                <ChevronRight className="ml-auto self-center text-muted-foreground" aria-hidden />
              </button>

              <p className="mt-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Client formats</p>
              {saved.formats === null ? <p className="text-sm text-muted-foreground">Loading saved formats…</p> : null}
              {saved.formats?.map((format) => (
                // The delete control sits inside the card, before the arrow (a button cannot hold another button).
                <div key={format.id} className="relative">
                  <button type="button" className={cn(CARD, confirming === format.id ? "pr-44" : "pr-24")} onClick={() => choose(format)}>
                    <FileSpreadsheet className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                    <span className="grid min-w-0 gap-0.5">
                      <span className="font-medium break-words">{format.name}</span>
                      <span className="text-sm break-all text-muted-foreground">{format.fileName}</span>
                    </span>
                  </button>
                  <div className="absolute inset-y-0 right-3 flex items-center gap-1">
                    {confirming === format.id ? (
                      <>
                        <Button type="button" size="sm" variant="destructive" loading={saved.deleting === format.id}
                          onClick={async () => { await saved.remove(format); setConfirming(null); }}>Delete</Button>
                        <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(null)}>Keep</Button>
                      </>
                    ) : (
                      <>
                        <Button type="button" variant="ghost" size="icon" className="text-muted-foreground hover:text-danger"
                          aria-label={`Delete format ${format.name}`} title="Delete this format" onClick={() => setConfirming(format.id)}>
                          <Trash2 />
                        </Button>
                        <ChevronRight className="pointer-events-none size-5 text-muted-foreground" aria-hidden />
                      </>
                    )}
                  </div>
                </div>
              ))}
              <button type="button" className={cn(CARD, "border-dashed")} onClick={() => setStep("upload")}>
                <Plus className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                <span className="grid gap-0.5">
                  <span className="font-medium">Upload new format</span>
                  <span className="text-sm text-muted-foreground">A client&apos;s own BOQ Excel, e.g. their RFQ.</span>
                </span>
              </button>
            </>
          ) : null}

          {step === "prodisenyo" ? (
            <div className="grid gap-6">
              <NumberedListField label="Exclusions" addLabel="Add exclusion" placeholder="e.g. Glass works (materials and labor)"
                value={quote.exclusions} onChange={(exclusions) => editor.setQuote({ exclusions })} />
              <NumberedListField label="Terms and conditions" addLabel="Add term" placeholder="e.g. Price validity: 90 days"
                value={quote.terms} onChange={(terms) => editor.setQuote({ terms })} />
            </div>
          ) : null}

          {step === "client" && chosen ? (
            <div className="grid gap-3">
              {(chosen.layout.details ?? []).map((detail, i) => (
                <FormField key={`${detail.row}-${detail.col}`} label={detail.label} htmlFor={`cf-detail-${i}`}>
                  <Input id={`cf-detail-${i}`} maxLength={300} value={values[i] ?? ""} placeholder={`Not in this project yet, e.g. ${detail.value}`.slice(0, 80)}
                    onChange={(e) => setValues((current) => current.map((value, j) => (j === i ? e.target.value : value)))} />
                </FormField>
              ))}
              {chosen.layout.preparedBy && preparedByName ? (
                <p className="text-sm text-muted-foreground">Prepared by: <strong className="text-foreground">{preparedByName}</strong></p>
              ) : null}
              <p className="text-sm text-muted-foreground">
                Filled from this project. Type any that are empty, or leave them blank.
                The client&apos;s item list and totals are replaced with this BOQ. Exclusions and terms are only printed on the Prodisenyo format.
              </p>
            </div>
          ) : null}

          {step === "upload" ? <ClientFormatUpload state={upload} /> : null}
        </div>

        {step !== "choose" && !(step === "upload" && !upload.grid) ? (
          <DialogFooter className="static mx-0 mt-0 grid shrink-0 grid-cols-1 px-5 py-3 sm:mx-0 sm:grid-cols-2 sm:px-5 sm:py-3">
            {step === "prodisenyo" ? (pdfHref ? (
              <>
                {/* Previews on the left (outline), downloads on the right (teal); BOQ row, then DE row. */}
                <a href={pdfHref} target="_blank" rel="noopener" className={OUTLINE}><FileDown /> Preview BOQ PDF</a>
                <a href={`${pdfHref}&download=1`} download className={buttonVariants()}><Download /> Download BOQ PDF</a>
                <a href={`${pdfHref}&detailed=1`} target="_blank" rel="noopener" className={OUTLINE}><FileDown /> Preview DE PDF</a>
                <a href={`${pdfHref}&detailed=1&download=1`} download className={buttonVariants()}><Download /> Download DE PDF</a>
              </>
            ) : waiting) : null}
            {step === "client" ? (clientHref && pdfHref ? (
              <>
                <a href={`${clientHref}&format=pdf`} target="_blank" rel="noopener" className={OUTLINE}><FileDown /> Preview PDF</a>
                <a href={`${clientHref}&format=pdf&download=1`} download className={buttonVariants()}><Download /> Download PDF</a>
                <a href={`${clientHref}&format=xlsx&download=1`} download className={cn(buttonVariants(), "sm:col-start-2")}><Download /> Download Excel</a>
              </>
            ) : waiting) : null}
            {step === "upload" && upload.grid ? (
              <Button type="button" className="sm:col-start-2" loading={saved.saving}
                disabled={!upload.layout || !upload.file || !upload.name.trim() || upload.reading}
                onClick={async () => {
                  if (!upload.file || !upload.layout) return;
                  const format = await saved.save(upload.file, upload.name.trim(), upload.layout);
                  if (format) { upload.reset(); choose(format); }
                }}>
                Save format <ChevronRight />
              </Button>
            ) : null}
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
