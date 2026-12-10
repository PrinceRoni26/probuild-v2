"use client";

import { Button } from "@/components/ui/button";
import { TourSlot } from "@/features/tutorial/components/TourSlot";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatPeso } from "@/lib/money";
import { draftBoqCents } from "@/features/estimates/utils/estimateLines";
import { computeQuotation, parseDraftQuote, vatText } from "@/features/estimates/utils/quotation";
import type { EstimateEditorApi } from "@/features/estimates/hooks/useEstimateEditor";
import { NativeSelect } from "@/components/app/FormField";
import type { VatMode } from "@/types/app";

/**
 * "Pricing" (D-074): CP, OCM, VAT and the discount, with the totals they give. VAT is chosen here,
 * per estimate (D-130). Opened from the button next to "Add material"; changes autosave with the estimate.
 */
export function PricingDialog({ editor, onClose }: { editor: EstimateEditorApi; onClose: () => void }) {
  const { quote } = editor;
  const numbers = parseDraftQuote(quote);
  const totals = numbers ? computeQuotation(editor.boq.map((item) => ({ ...item, directCents: draftBoqCents(item) })), numbers, numbers.vat) : null;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[88dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl sm:p-0">
        <DialogHeader className="shrink-0 border-b px-5 pt-4 pb-3 pr-14">
          <DialogTitle>Edit pricing</DialogTitle>
          <DialogDescription>Indirect costs and discount added on top of the materials, labor and equipment.</DialogDescription>
        </DialogHeader>
        <TourSlot id="pricing-dialog" className="shrink-0 border-b px-5 py-3" />

        <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto overscroll-contain px-5 py-4 sm:grid-cols-2">
          <div className="grid content-start gap-2">
            <h3 className="text-sm font-semibold">Indirect costs</h3>
            <PctRow label={quote.indirect1Label} pct={quote.indirect1Pct} n={1}
              onLabel={(value) => editor.setQuote({ indirect1Label: value })} onPct={(value) => editor.setQuote({ indirect1Pct: value })} />
            <PctRow label={quote.indirect2Label} pct={quote.indirect2Pct} n={2}
              onLabel={(value) => editor.setQuote({ indirect2Label: value })} onPct={(value) => editor.setQuote({ indirect2Pct: value })} />
            <PctRow label={quote.indirect3Label} pct={quote.indirect3Pct} n={3} muted={!quote.indirect3Applied}
              onLabel={(value) => editor.setQuote({ indirect3Label: value })} onPct={(value) => editor.setQuote({ indirect3Pct: value })} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4" checked={quote.indirect3Applied}
                onChange={(e) => editor.setQuote({ indirect3Applied: e.target.checked })} />
              Include {quote.indirect3Label || "VAT"} in the total
            </label>

            <h3 className="mt-3 text-sm font-semibold">VAT</h3>
            <div className="flex items-center gap-2">
              <NativeSelect aria-label="VAT" className="min-w-0 flex-1" value={quote.vatMode}
                onChange={(e) => editor.setQuote({ vatMode: e.target.value as VatMode })}>
                <option value="exclusive">VAT exclusive (added on top)</option>
                <option value="inclusive">VAT inclusive (already in prices)</option>
                <option value="none">No VAT</option>
              </NativeSelect>
              <Input aria-label="VAT rate" inputMode="decimal" className="w-16 shrink-0 text-right" disabled={quote.vatMode === "none"}
                value={quote.vatMode === "none" ? "0" : quote.vatRate} onChange={(e) => editor.setQuote({ vatRate: e.target.value })} />
              <span className="w-3 shrink-0 text-sm text-muted-foreground">%</span>
            </div>

            <h3 className="mt-3 text-sm font-semibold">Discount <span className="font-normal text-muted-foreground">· optional</span></h3>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted-foreground">₱</span>
              <Input aria-label="Discount" data-kind="peso" data-allow-zero inputMode="decimal" className="pl-6 text-right" placeholder="0.00"
                value={quote.discount} onChange={(e) => editor.setQuote({ discount: e.target.value })} />
            </div>
          </div>

          <dl className="grid content-start gap-1.5 rounded-lg bg-muted/50 p-3 text-sm">
            {totals ? (
              <>
                <Line label="Direct cost" cents={totals.directCents} />
                <Line label="Total indirect cost" cents={totals.indirectCents} />
                <Line label="Total project cost" cents={totals.projectCents} strong />
                {numbers?.discountCents ? <Line label="Discount" cents={-numbers.discountCents} /> : null}
                <Line label="Grand total" cents={totals.grandCents} strong />
                <p className="text-xs text-muted-foreground">{vatText(numbers!.vat)}</p>
              </>
            ) : (
              <p className="text-muted-foreground">Use a % from 0 to 100 (VAT too) and a valid discount.</p>
            )}
          </dl>
        </div>

        <DialogFooter className="static mx-0 mt-0 shrink-0 px-5 py-3 sm:mx-0 sm:px-5 sm:py-3">
          <Button type="button" onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Line({ label, cents, strong }: { label: string; cents: number; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? "border-t pt-1.5 font-semibold" : ""}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{formatPeso(cents)}</dd>
    </div>
  );
}

function PctRow({
  label, pct, n, muted, onLabel, onPct,
}: {
  label: string;
  pct: string;
  n: number;
  muted?: boolean;
  onLabel: (value: string) => void;
  onPct: (value: string) => void;
}) {
  return (
    // Same column widths on every row (name · % box · % sign), so the rows line up.
    <div className="flex items-center gap-2">
      <Input aria-label={`Indirect cost ${n} name`} maxLength={60} className={`min-w-0 flex-1 ${muted ? "text-muted-foreground" : ""}`}
        value={label} onChange={(e) => onLabel(e.target.value)} />
      <Input aria-label={`Indirect cost ${n} percent`} inputMode="decimal" className={`w-16 shrink-0 text-right ${muted ? "text-muted-foreground" : ""}`}
        value={pct} onChange={(e) => onPct(e.target.value)} />
      <span className="w-3 shrink-0 text-sm text-muted-foreground">%</span>
    </div>
  );
}
