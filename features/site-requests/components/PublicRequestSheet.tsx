"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { flagField, markServerFieldErrors } from "@/lib/fieldErrors";
import { resubmitSiteRequestAction, submitSiteRequestAction } from "@/actions/siteRequests";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/app/FormField";
import { Notice } from "@/components/app/PageHeader";
import { ResponsiveSheet } from "@/components/app/ResponsiveSheet";
import { parseQuantityToHundredths } from "@/lib/money";
import { addMine } from "@/features/site-requests/utils/deviceStore";
import { PlanProgress } from "@/features/site-requests/components/PlanProgress";
import { NeededByPicker } from "@/features/site-requests/components/NeededByPicker";
import { senderReady, type Sender } from "@/features/site-requests/components/SenderOnboarding";
import type { Pick } from "@/features/site-requests/components/PublicPlanList";
import { isFullyDelivered, type TrackerItem } from "@/features/site-requests/types";

export type SheetMode = { kind: "new"; pick: Pick } | { kind: "edit"; item: TrackerItem };

export function PublicRequestSheet({
  mode, projectId, today, sender, onChangeSender, onClose, onSent,
}: {
  mode: SheetMode; projectId: string; today: string; sender: Sender;
  onChangeSender: () => void; onClose: () => void; onSent: (requestNo: number) => void;
}) {
  const router = useRouter();
  const edit = mode.kind === "edit" ? mode.item : null;
  const pick = mode.kind === "new" ? mode.pick : null;
  // A plan pick always carries its estimate line; anything else is sent as outside the plan.
  const line = pick?.type === "plan" && pick.line.lineId ? pick.line : null;
  const other = pick?.type === "other" ? pick : pick?.type === "plan" && !pick.line.lineId ? { type: "other" as const, name: pick.line.name, unit: pick.line.unit } : null;
  const extra = line ? isFullyDelivered(line) : false;

  const [itemName, setItemName] = useState(other?.name ?? "");
  const [unit, setUnit] = useState(other?.unit ?? "");
  const [quantity, setQuantity] = useState(edit ? String(edit.quantity) : "");
  const [neededBy, setNeededBy] = useState(edit && edit.neededBy >= today ? edit.neededBy : "");
  const [notes, setNotes] = useState(edit?.notes ?? "");
  const [showNote, setShowNote] = useState(Boolean(edit?.notes));
  const [aboveReason, setAboveReason] = useState(edit?.aboveReason ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const typed = parseQuantityToHundredths(quantity);
  const above = line?.left != null && typed !== null && typed > Math.round(Math.max(line.left, 0) * 100);
  const showAbove = above || Boolean(edit?.aboveReason);
  const unitLabel = edit?.unit ?? line?.unit ?? unit;
  const title = edit ? `Fix & resend #${edit.requestNo}` : line ? (extra ? `More ${line.name}` : line.name) : other?.name ? other.name : "Something not on the plan";

  function fail(result: { error: string; fieldErrors?: Record<string, string> }) {
    setError(result.error);
    toast.error(result.error);
    if (result.fieldErrors) markServerFieldErrors(result.fieldErrors);
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!senderReady(sender)) return onChangeSender();
    if (typed === null || typed <= 0) return flagField("sheet-qty", "Enter how many you need.");
    if (!neededBy) {
      toast.error("Choose when you need it.", { id: "form-validation" });
      return setError("Choose when you need it.");
    }
    if (above && !aboveReason.trim()) return flagField("sheet-above", "Say why you need more than the plan.");
    const common = { ...sender, quantity, neededBy, priority: "medium" as const, notes, aboveReason: showAbove ? aboveReason : "" };
    startTransition(async () => {
      if (edit) {
        const result = await resubmitSiteRequestAction({ ...common, id: edit.id, version: edit.version });
        if (!result.ok) return fail(result);
        toast.success(`Request #${edit.requestNo} sent back to the CEO.`);
        onSent(0);
      } else {
        const form = new FormData();
        form.set("website", String(new FormData(event.currentTarget).get("website") ?? ""));
        Object.entries({ ...common, projectId, estimateItemId: line?.lineId ?? "", itemName, unit }).forEach(([key, value]) => form.set(key, value));
        const result = await submitSiteRequestAction(form);
        if (!result.ok) return fail(result);
        addMine(result.data.requestNo);
        toast.success(`Request #${result.data.requestNo} sent to the CEO.`);
        onSent(result.data.requestNo);
      }
      router.refresh();
    });
  }

  return (
    <ResponsiveSheet title={title} description="Goes straight to the CEO for approval." onClose={onClose} dismissible={!pending}
      footer={
        <div className="grid gap-2">
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <Button type="submit" form="site-request-form" size="lg" className="h-12 w-full text-base" loading={pending}>
            {pending ? "Sending…" : edit ? "Resend to CEO" : "Send to CEO"}
          </Button>
        </div>
      }>
      <form id="site-request-form" onSubmit={submit} className="grid gap-5" aria-busy={pending}>
        <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <input name="website" type="text" tabIndex={-1} autoComplete="off" />
        </div>

        {edit?.reason ? <Notice tone="danger">CEO: {edit.reason}</Notice> : null}
        {line ? <PlanProgress line={line} /> : null}
        {extra ? (
          <p className="text-sm text-muted-foreground">Everything planned has arrived. Extra goes to the CEO as <strong className="text-foreground">above the plan</strong>, so say why it&apos;s needed.</p>
        ) : null}

        {other ? (
          <div className="grid grid-cols-[1fr_6.5rem] gap-3">
            <FormField label="Item" htmlFor="sheet-item">
              <Input id="sheet-item" name="itemName" required className="h-12 text-base" value={itemName} maxLength={200} onChange={(e) => setItemName(e.target.value)} />
            </FormField>
            <FormField label="Unit" htmlFor="sheet-unit">
              <Input id="sheet-unit" name="unit" required className="h-12 text-base" value={unit} maxLength={40} placeholder="pcs" autoCapitalize="none"
                onChange={(e) => setUnit(e.target.value)} />
            </FormField>
          </div>
        ) : null}

        <FormField label="How many?" htmlFor="sheet-qty">
          <div className="relative">
            <Input id="sheet-qty" name="quantity" required data-kind="quantity" className="h-14 pr-20 text-xl font-semibold tabular-nums" inputMode="decimal" value={quantity} autoFocus={!other || Boolean(other.name)}
              placeholder="0" onChange={(e) => setQuantity(e.target.value)} />
            {unitLabel ? <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-base text-muted-foreground">{unitLabel}</span> : null}
          </div>
        </FormField>

        {showAbove ? (
          <FormField label="Why more than the plan?" htmlFor="sheet-above" hint="The CEO sees this.">
            {above && !extra ? <p className="flex items-center gap-1.5 text-sm text-danger"><AlertTriangle aria-hidden className="size-4" /> More than what is left on the plan.</p> : null}
            <Textarea id="sheet-above" name="aboveReason" required={above} value={aboveReason} maxLength={1000} onChange={(e) => setAboveReason(e.target.value)} />
          </FormField>
        ) : null}

        <NeededByPicker value={neededBy} onChange={setNeededBy} today={today} />

        {showNote ? (
          <FormField label="Note (optional)" htmlFor="sheet-notes">
            <Textarea id="sheet-notes" name="notes" value={notes} maxLength={1000} placeholder="Brand, size, where to deliver…" onChange={(e) => setNotes(e.target.value)} />
          </FormField>
        ) : (
          <button type="button" onClick={() => setShowNote(true)}
            className="min-h-11 justify-self-start rounded-md px-1 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            + Add a note
          </button>
        )}

        <p className="text-sm text-muted-foreground">
          Sending as <strong className="text-foreground">{sender.name || "—"}</strong>{sender.phone ? ` · ${sender.phone}` : ""}{" "}
          <button type="button" onClick={onChangeSender} className="min-h-9 max-sm:min-h-11 font-medium text-primary underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            Change
          </button>
        </p>
      </form>
    </ResponsiveSheet>
  );
}
