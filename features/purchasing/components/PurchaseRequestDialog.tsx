"use client";

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { createPurchaseRequestAction, resubmitPurchaseRequestAction } from "@/actions/purchasing";
import { forwardSiteLineAction } from "@/actions/siteRequests";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField, NativeSelect } from "@/components/app/FormField";
import { Notice } from "@/components/app/PageHeader";
import { useRunAction } from "@/components/app/useRunAction";
import { manilaToday } from "@/lib/dates";
import { formatPeso, formatQuantity, lineTotalCents, parseQuantityToHundredths, toCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import { PRIORITY_LABELS } from "@/features/purchasing/utils/purchaseStatus";
import type { PlannedLineOption } from "@/features/purchasing/utils/materialPlan";
import type { PersonOption, PurchasePriority, PurchaseRequestRow } from "@/types/app";

export type { PlannedLineOption };

/** Prefill for "Request more" or a no-login site line being sent on (siteLineId). */
export type RequestPreset = {
  estimateItemId: string | null; itemName: string; unit: string;
  quantity?: string; neededBy?: string; notes?: string; siteLineId?: string;
};

export type RequestDialogMode =
  | { kind: "create"; projectId: string; projectName?: string; plannedLines: PlannedLineOption[]; preset?: RequestPreset }
  | { kind: "resubmit"; request: PurchaseRequestRow; plannedLines: PlannedLineOption[] };

const choiceClass = (active: boolean) => cn(
  "flex cursor-pointer gap-3 rounded-lg border border-input p-3 text-sm transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
  active ? "border-2 border-primary bg-brand-soft" : "hover:bg-muted",
);

export function PurchaseRequestDialog({
  open, onOpenChange, mode, purchasers,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: RequestDialogMode;
  purchasers: PersonOption[];
}) {
  const existing = mode.kind === "resubmit" ? mode.request : null;
  const preset = mode.kind === "create" ? mode.preset : undefined;
  const pickLine = mode.kind === "create" && (!preset || Boolean(preset.siteLineId));
  const initialLine = existing?.estimate_item_id ?? preset?.estimateItemId ?? (pickLine ? mode.plannedLines[0]?.id ?? "" : "");
  const [planned, setPlanned] = useState(existing ? Boolean(existing.estimate_item_id) : preset ? Boolean(preset.estimateItemId) : mode.plannedLines.length > 0);
  const [lineId, setLineId] = useState<string>(initialLine);
  const [itemName, setItemName] = useState(existing?.item_name ?? preset?.itemName ?? "");
  const [unit, setUnit] = useState(existing?.unit ?? preset?.unit ?? "");
  const [quantity, setQuantity] = useState(existing ? String(Number(existing.quantity)) : preset?.quantity ?? "");
  const [neededBy, setNeededBy] = useState(existing?.needed_by ?? preset?.neededBy ?? "");
  const [priority, setPriority] = useState<PurchasePriority>(existing?.priority ?? "medium");
  const [purchaserId, setPurchaserId] = useState(existing?.purchaser_id ?? purchasers[0]?.id ?? "");
  const [notes, setNotes] = useState(existing?.notes ?? preset?.notes ?? "");
  const [aboveReason, setAboveReason] = useState(existing?.above_estimate_reason ?? "");
  const { pending, run } = useRunAction();

  const line = planned ? mode.plannedLines.find((entry) => entry.id === lineId) : undefined;
  const own = line && existing?.estimate_item_id === line.id ? Number(existing.quantity) : 0;
  const remaining = line ? line.remaining + own : null;
  const typed = parseQuantityToHundredths(quantity);
  const aboveBy = remaining !== null && typed !== null ? typed - Math.round(remaining * 100) : 0;
  const aboveEstimate = aboveBy > 0;
  const unitLabel = line?.unit ?? unit;
  const estimated = line?.unitCost != null && typed !== null ? lineTotalCents(typed, toCents(line.unitCost)) : null;
  const fields = { itemName, unit, quantity, neededBy, priority, purchaserId, notes, aboveReason: aboveEstimate ? aboveReason : "" };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const ok =
      preset?.siteLineId
        ? await run(() => forwardSiteLineAction({ ...fields, lineId: preset.siteLineId!, estimateItemId: line ? line.id : null }), {
            success: "Site item sent to the CEO for approval.",
          })
        : mode.kind === "create"
        ? await run(() => createPurchaseRequestAction({ ...fields, projectId: mode.projectId, estimateItemId: line ? line.id : null }), {
            success: "Request sent to the CEO for approval.",
          })
        : await run(() => resubmitPurchaseRequestAction({ ...fields, id: mode.request.id, version: mode.request.version }), {
            success: "Request resubmitted to the CEO.",
          });
    if (ok) onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[94dvh] gap-0 overflow-y-auto p-0 sm:max-w-2xl">
        <DialogHeader className="border-b p-5">
          <DialogTitle className="font-heading text-xl text-brand-deep">
            {existing ? `Revise request #${existing.request_no}` : preset?.siteLineId ? "Send site item to the CEO" : preset ? "Request more" : "New purchase request"}
          </DialogTitle>
          <DialogDescription>
            {mode.kind === "create" && mode.projectName ? `${mode.projectName} · ` : ""}The CEO approves it once, then the purchaser buys it.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid">
          <div className="grid gap-4 p-5">
            {existing?.return_reason ? <Notice tone="danger">CEO: {existing.return_reason}</Notice> : null}
            {preset?.siteLineId ? (
              <Notice>From site: {preset.quantity} {preset.unit} of “{preset.itemName}”. Match it to an estimate line if it is planned.</Notice>
            ) : null}
            {pickLine ? (
              <fieldset className="grid gap-2">
                <legend className="mb-2 text-sm font-medium">What is it for?</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className={choiceClass(planned)}>
                    <input type="radio" name="planned" checked={planned} onChange={() => setPlanned(true)} disabled={mode.plannedLines.length === 0} className="mt-0.5 accent-primary" />
                    <span><span className="block font-semibold">A line on the estimate</span><span className="text-muted-foreground">Quantity is checked against the plan</span></span>
                  </label>
                  <label className={choiceClass(!planned)}>
                    <input type="radio" name="planned" checked={!planned} onChange={() => setPlanned(false)} className="mt-0.5 accent-primary" />
                    <span><span className="block font-semibold">Not on the estimate</span><span className="text-muted-foreground">Marked unplanned for the CEO</span></span>
                  </label>
                </div>
              </fieldset>
            ) : null}

            {planned && pickLine ? (
              <FormField label="Estimate line" htmlFor="pr-line">
                <NativeSelect id="pr-line" value={lineId} onChange={(e) => setLineId(e.target.value)} className="h-11" required>
                  {mode.plannedLines.map((entry) => (
                    <option key={entry.id} value={entry.id}>{entry.label} — {formatQuantity(Math.max(entry.remaining, 0))} {entry.unit} left of {formatQuantity(entry.planned)}</option>
                  ))}
                </NativeSelect>
              </FormField>
            ) : null}
            {line ? (
              <dl className="grid grid-cols-3 gap-3 rounded-lg bg-muted px-4 py-3 text-sm">
                <div><dt className="text-muted-foreground">Planned</dt><dd className="font-semibold">{formatQuantity(line.planned)} {line.unit}</dd></div>
                <div><dt className="text-muted-foreground">Already requested</dt><dd className="font-semibold">{formatQuantity(line.requested - own)} {line.unit}</dd></div>
                <div><dt className="text-muted-foreground">Estimate unit cost</dt><dd className="font-semibold">{line.unitCost === null ? "—" : formatPeso(toCents(line.unitCost))}</dd></div>
              </dl>
            ) : null}
            {!line ? (
              <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
                <FormField label="Item" htmlFor="pr-item">
                  <Input id="pr-item" value={itemName} onChange={(e) => setItemName(e.target.value)} required maxLength={200} className="h-11" />
                </FormField>
                <FormField label="Unit" htmlFor="pr-unit">
                  <Input id="pr-unit" value={unit} onChange={(e) => setUnit(e.target.value)} required maxLength={40} className="h-11" placeholder="bags" />
                </FormField>
              </div>
            ) : existing || preset ? <p className="text-sm font-medium">{line.itemName}</p> : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label={`Quantity${unitLabel ? ` (${unitLabel})` : ""}`} htmlFor="pr-qty">
                <Input id="pr-qty" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} required className="h-11"
                  aria-invalid={aboveEstimate || undefined} aria-describedby={aboveEstimate ? "pr-above-note" : undefined} />
              </FormField>
              <FormField label="Needed by" htmlFor="pr-needed">
                <Input id="pr-needed" type="date" min={manilaToday()} value={neededBy} onChange={(e) => setNeededBy(e.target.value)} required className="h-11" />
              </FormField>
            </div>

            {aboveEstimate && remaining !== null ? (
              <>
                <p id="pr-above-note" className="flex gap-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
                  <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
                  <span>{quantity} {unitLabel} is <strong>{formatQuantity(aboveBy / 100)} more than the {formatQuantity(Math.max(remaining, 0))} left</strong> on the estimate. You can still send it; tell the CEO why.</span>
                </p>
                <FormField label="Why more than planned? (required)" htmlFor="pr-above">
                  <Textarea id="pr-above" value={aboveReason} onChange={(e) => setAboveReason(e.target.value)} maxLength={1000} required />
                </FormField>
              </>
            ) : null}

            <fieldset className="grid gap-2">
              <legend className="mb-2 text-sm font-medium">Priority</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {Object.entries(PRIORITY_LABELS).map(([value, label]) => (
                  <label key={value} className={cn(
                    "flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-input text-sm font-medium has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                    priority === value ? "border-2 border-primary bg-brand-soft text-secondary-foreground" : "hover:bg-muted",
                  )}>
                    <input type="radio" name="priority" value={value} checked={priority === value} onChange={() => setPriority(value as PurchasePriority)} className="sr-only" />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Purchaser" htmlFor="pr-purchaser">
                <NativeSelect id="pr-purchaser" value={purchaserId} onChange={(e) => setPurchaserId(e.target.value)} required className="h-11">
                  {purchasers.length === 0 ? <option value="">No active purchasers</option> : null}
                  {purchasers.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
                </NativeSelect>
              </FormField>
              <FormField label="Notes (optional)" htmlFor="pr-notes">
                <Input id="pr-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} className="h-11" />
              </FormField>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/40 px-5 py-4">
            <p className="text-sm text-muted-foreground">
              {estimated !== null ? <>Estimated cost <strong className="text-foreground">≈ {formatPeso(estimated)}</strong> ({quantity} × {formatPeso(toCents(line!.unitCost!))})</> : "Cost is set when the purchaser gets a price."}
            </p>
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="h-11" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
              <Button type="submit" className="h-11 px-5" loading={pending} disabled={!purchaserId}>{pending ? "Sending…" : "Send to CEO"}</Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
