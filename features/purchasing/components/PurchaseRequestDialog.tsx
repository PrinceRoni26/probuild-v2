"use client";

import { useState } from "react";
import { createPurchaseRequestAction, resubmitPurchaseRequestAction } from "@/actions/purchasing";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField, NativeSelect } from "@/components/app/FormField";
import { Notice } from "@/components/app/PageHeader";
import { useRunAction } from "@/components/app/useRunAction";
import { manilaToday } from "@/lib/dates";
import { formatQuantity, parseQuantityToHundredths } from "@/lib/money";
import { PRIORITY_LABELS } from "@/features/purchasing/utils/purchaseStatus";
import type { PersonOption, PurchasePriority, PurchaseRequestRow } from "@/types/app";

export type PlannedLineOption = { id: string; label: string; unit: string; remaining: number };

export type RequestDialogMode =
  | { kind: "create"; projectId: string; plannedLines: PlannedLineOption[]; preset?: { estimateItemId: string | null; itemName: string; unit: string } }
  | { kind: "resubmit"; request: PurchaseRequestRow; plannedLines: PlannedLineOption[] };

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
  const [lineId, setLineId] = useState<string>(existing?.estimate_item_id ?? preset?.estimateItemId ?? "");
  const [itemName, setItemName] = useState(existing?.item_name ?? preset?.itemName ?? "");
  const [unit, setUnit] = useState(existing?.unit ?? preset?.unit ?? "");
  const [quantity, setQuantity] = useState(existing ? String(Number(existing.quantity)) : "");
  const [neededBy, setNeededBy] = useState(existing?.needed_by ?? "");
  const [priority, setPriority] = useState<PurchasePriority>(existing?.priority ?? "medium");
  const [purchaserId, setPurchaserId] = useState(existing?.purchaser_id ?? purchasers[0]?.id ?? "");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [aboveReason, setAboveReason] = useState(existing?.above_estimate_reason ?? "");
  const { pending, run } = useRunAction();

  const planned = mode.plannedLines.find((line) => line.id === lineId);
  // A returned request's own quantity is not "used" against the estimate.
  const remaining = planned ? planned.remaining + (existing?.estimate_item_id === planned.id ? Number(existing.quantity) : 0) : null;
  const typed = parseQuantityToHundredths(quantity);
  const aboveEstimate = remaining !== null && typed !== null && typed > Math.round(remaining * 100);
  const fields = { itemName, unit, quantity, neededBy, priority, purchaserId, notes, aboveReason: aboveEstimate ? aboveReason : "" };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const ok =
      mode.kind === "create"
        ? await run(() => createPurchaseRequestAction({ ...fields, projectId: mode.projectId, estimateItemId: lineId || null }), {
            success: "Request sent to the CEO for approval.",
          })
        : await run(() => resubmitPurchaseRequestAction({ ...fields, id: mode.request.id, version: mode.request.version }), {
            success: "Request resubmitted to the CEO.",
          });
    if (ok) onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{existing ? `Revise request #${existing.request_no}` : preset ? "Request more" : "New purchase request"}</DialogTitle>
          <DialogDescription>The CEO approves the request. The purchaser you choose then buys it, in one go or in parts.</DialogDescription>
        </DialogHeader>
        {existing?.return_reason ? <Notice tone="danger">CEO: {existing.return_reason}</Notice> : null}
        <form onSubmit={submit} className="grid gap-3">
          {mode.kind === "create" ? (
            <FormField label="What to buy" htmlFor="pr-line"
              hint={planned ? `${formatQuantity(remaining)} ${planned.unit} left in the approved estimate.` : "Unplanned items are flagged in cost tracking."}>
              <NativeSelect id="pr-line" value={lineId} onChange={(e) => setLineId(e.target.value)}>
                <option value="">Unplanned item (not in the estimate)</option>
                {mode.plannedLines.map((line) => (
                  <option key={line.id} value={line.id}>{line.label} — {formatQuantity(line.remaining)} {line.unit} left</option>
                ))}
              </NativeSelect>
            </FormField>
          ) : null}
          {!planned ? (
            <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
              <FormField label="Item" htmlFor="pr-item">
                <Input id="pr-item" value={itemName} onChange={(e) => setItemName(e.target.value)} required maxLength={200} disabled={Boolean(existing?.estimate_item_id)} />
              </FormField>
              <FormField label="Unit" htmlFor="pr-unit">
                <Input id="pr-unit" value={unit} onChange={(e) => setUnit(e.target.value)} required maxLength={40} disabled={Boolean(existing?.estimate_item_id)} />
              </FormField>
            </div>
          ) : existing ? <p className="text-sm">{existing.item_name} ({existing.unit})</p> : null}
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label={`Quantity${planned ? ` (${planned.unit})` : ""}`} htmlFor="pr-qty">
              <Input id="pr-qty" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
            </FormField>
            <FormField label="Needed by" htmlFor="pr-needed">
              <Input id="pr-needed" type="date" min={manilaToday()} value={neededBy} onChange={(e) => setNeededBy(e.target.value)} required />
            </FormField>
            <FormField label="Priority" htmlFor="pr-priority">
              <NativeSelect id="pr-priority" value={priority} onChange={(e) => setPriority(e.target.value as PurchasePriority)}>
                {Object.entries(PRIORITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </NativeSelect>
            </FormField>
          </div>
          {aboveEstimate ? (
            <FormField label="Why is more than the estimate needed?" htmlFor="pr-above"
              hint="This is more than what is left in the estimate. The CEO sees your reason when approving.">
              <Textarea id="pr-above" value={aboveReason} onChange={(e) => setAboveReason(e.target.value)} maxLength={1000} required />
            </FormField>
          ) : null}
          <FormField label="Purchaser" htmlFor="pr-purchaser">
            <NativeSelect id="pr-purchaser" value={purchaserId} onChange={(e) => setPurchaserId(e.target.value)} required>
              {purchasers.length === 0 ? <option value="">No active purchasers</option> : null}
              {purchasers.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
            </NativeSelect>
          </FormField>
          <FormField label="Notes (optional)" htmlFor="pr-notes">
            <Textarea id="pr-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
            <Button type="submit" disabled={pending || !purchaserId}>{pending ? "Sending…" : "Send to CEO"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
