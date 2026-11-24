"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { resubmitSiteRequestAction, submitSiteRequestAction } from "@/actions/siteRequests";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/app/FormField";
import { Notice } from "@/components/app/PageHeader";
import { formatQuantity, parseQuantityToHundredths } from "@/lib/money";
import { cn } from "@/lib/utils";
import { addDays, addMine } from "@/features/site-requests/utils/shrinkPhoto";
import { SitePhotoPicker } from "@/features/site-requests/components/SitePhotoPicker";
import { SenderFields, type Sender } from "@/features/site-requests/components/SenderFields";
import type { PublicPlanLine, TrackerItem } from "@/features/site-requests/types";
import type { PurchasePriority } from "@/types/app";

export type SheetMode = { kind: "new"; line: PublicPlanLine | null } | { kind: "edit"; item: TrackerItem };

const PRIORITY: { value: PurchasePriority; label: string }[] = [
  { value: "low", label: "Low" }, { value: "medium", label: "Normal" }, { value: "high", label: "High" }, { value: "urgent", label: "Urgent" },
];
const chip = (active: boolean) => cn(
  "min-h-10 rounded-full border px-3.5 text-sm transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
  active ? "border-primary bg-brand-soft font-semibold text-primary" : "border-input hover:bg-muted",
);

export function PublicRequestSheet({
  mode, projectId, today, sender, onSenderChange, onClose, onSent,
}: {
  mode: SheetMode; projectId: string; today: string; sender: Sender;
  onSenderChange: (sender: Sender) => void; onClose: () => void; onSent: (requestNo: number) => void;
}) {
  const router = useRouter();
  const edit = mode.kind === "edit" ? mode.item : null;
  const line = mode.kind === "new" ? mode.line : null;
  const [itemName, setItemName] = useState("");
  const [unit, setUnit] = useState("");
  const [quantity, setQuantity] = useState(edit ? String(edit.quantity) : "");
  const [neededBy, setNeededBy] = useState(edit && edit.neededBy >= today ? edit.neededBy : "");
  const [priority, setPriority] = useState<PurchasePriority>(edit?.priority ?? "medium");
  const [notes, setNotes] = useState(edit?.notes ?? "");
  const [aboveReason, setAboveReason] = useState(edit?.aboveReason ?? "");
  const [photos, setPhotos] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const typed = parseQuantityToHundredths(quantity);
  const above = line?.left != null && typed !== null && typed > Math.round(line.left * 100);
  const showAbove = above || Boolean(edit?.aboveReason);
  const title = edit ? `Edit & resend #${edit.requestNo}` : line ? line.name : "Something not on the plan";
  const unitLabel = edit?.unit ?? line?.unit ?? unit;
  const dates = [["Today", today], ["Tomorrow", addDays(today, 1)], ["In 3 days", addDays(today, 3)], ["Next week", addDays(today, 7)]] as const;

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const common = { ...sender, quantity, neededBy, priority, notes, aboveReason: showAbove ? aboveReason : "" };
    startTransition(async () => {
      if (edit) {
        const result = await resubmitSiteRequestAction({ ...common, id: edit.id, version: edit.version });
        if (!result.ok) return setError(result.error);
        toast.success(`Request #${edit.requestNo} sent back to the CEO.`);
        onSent(0);
      } else {
        const form = new FormData();
        form.set("website", String(new FormData(event.currentTarget).get("website") ?? ""));
        Object.entries({ ...common, projectId, estimateItemId: line?.lineId ?? "", itemName, unit }).forEach(([key, value]) => form.set(key, value));
        photos.forEach((photo) => form.append("photos", photo));
        const result = await submitSiteRequestAction(form);
        if (!result.ok) return setError(result.error);
        addMine(result.data.requestNo);
        toast.success(`Request #${result.data.requestNo} sent to the CEO.`);
        onSent(result.data.requestNo);
      }
      router.refresh();
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="max-h-[94dvh] gap-0 overflow-y-auto p-0 sm:max-w-lg">
        <DialogHeader className="border-b p-5">
          <DialogTitle className="font-heading text-xl text-brand-deep">{title}</DialogTitle>
          <DialogDescription>Goes straight to the CEO for approval. The site engineer is kept informed.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4 p-5" aria-busy={pending}>
          <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
            <input name="website" type="text" tabIndex={-1} autoComplete="off" />
          </div>

          {edit?.reason ? <Notice tone="danger">CEO: {edit.reason}</Notice> : null}
          {line?.open.length ? (
            <Notice tone="warning">
              Already requested: {line.open.map((note) => `#${note.requestNo} ${note.by} · ${formatQuantity(note.quantity)} ${note.unit} (${note.stage})`).join("; ")}.
              Send only if more is really needed.
            </Notice>
          ) : null}
          {line && line.left !== null ? (
            <p className="rounded-lg bg-muted px-3 py-2 text-sm tabular-nums">
              Plan: {formatQuantity(line.planned ?? 0)} {line.unit} · requested {formatQuantity(line.requested)} ·{" "}
              <strong>{formatQuantity(Math.max(line.left, 0))} left</strong>
            </p>
          ) : null}

          {mode.kind === "new" && !line ? (
            <div className="grid grid-cols-[1fr_7rem] gap-3">
              <FormField label="Item" htmlFor="sheet-item">
                <Input id="sheet-item" className="h-11" value={itemName} maxLength={200} required placeholder="e.g. Tie wire #16"
                  onChange={(event) => setItemName(event.target.value)} />
              </FormField>
              <FormField label="Unit" htmlFor="sheet-unit">
                <Input id="sheet-unit" className="h-11" value={unit} maxLength={40} required placeholder="rolls" autoCapitalize="none"
                  onChange={(event) => setUnit(event.target.value)} />
              </FormField>
            </div>
          ) : null}

          <FormField label={`Quantity${unitLabel ? ` (${unitLabel})` : ""}`} htmlFor="sheet-qty">
            <Input id="sheet-qty" className="h-11 text-base tabular-nums" inputMode="decimal" value={quantity} required autoFocus
              onChange={(event) => setQuantity(event.target.value)} />
          </FormField>
          {showAbove ? (
            <FormField label="Why more than the plan?" htmlFor="sheet-above" hint="The CEO sees this when approving.">
              {above ? <p className="flex items-center gap-1.5 text-sm text-danger"><AlertTriangle aria-hidden className="size-4" /> This is more than what is left on the plan.</p> : null}
              <Textarea id="sheet-above" value={aboveReason} maxLength={1000} required={above} onChange={(event) => setAboveReason(event.target.value)} />
            </FormField>
          ) : null}

          <FormField label="Needed by" htmlFor="sheet-needed">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Quick dates">
              {dates.map(([label, value]) => (
                <button key={label} type="button" className={chip(neededBy === value)} aria-pressed={neededBy === value} onClick={() => setNeededBy(value)}>{label}</button>
              ))}
            </div>
            <Input id="sheet-needed" type="date" className="h-11" min={today} value={neededBy} required onChange={(event) => setNeededBy(event.target.value)} />
          </FormField>

          <fieldset className="grid gap-1.5">
            <legend className="mb-1 text-sm font-medium">How urgent?</legend>
            <div className="flex flex-wrap gap-2">
              {PRIORITY.map((option) => (
                <button key={option.value} type="button" className={chip(priority === option.value)} aria-pressed={priority === option.value}
                  onClick={() => setPriority(option.value)}>{option.label}</button>
              ))}
            </div>
          </fieldset>

          <FormField label="Notes (optional)" htmlFor="sheet-notes">
            <Textarea id="sheet-notes" value={notes} maxLength={1000} placeholder="Brand, size, where to deliver…" onChange={(event) => setNotes(event.target.value)} />
          </FormField>
          {!edit ? <SitePhotoPicker photos={photos} onChange={setPhotos} onError={setError} /> : null}
          <SenderFields sender={sender} onChange={onSenderChange} />

          {error ? <Notice tone="danger">{error}</Notice> : null}
          <div className="grid gap-2 sm:grid-cols-[auto_1fr]">
            <Button type="button" variant="outline" className="h-11" onClick={onClose} disabled={pending}>Back</Button>
            <Button type="submit" size="lg" className="h-11 text-base" loading={pending}>
              {pending ? "Sending…" : edit ? "Resend to CEO" : "Send to CEO"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
