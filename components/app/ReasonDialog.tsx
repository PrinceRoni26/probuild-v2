"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/app/FormField";

/** Confirmation dialog with an optional or required reason (return, cancel, void, remove). */
export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  reasonLabel = "Reason",
  requireReason,
  destructive,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel: string;
  reasonLabel?: string;
  requireReason: boolean;
  destructive?: boolean;
  pending: boolean;
  onConfirm: (reason: string) => Promise<boolean>;
}) {
  const [reason, setReason] = useState("");

  async function confirm(event: React.FormEvent) {
    event.preventDefault();
    const ok = await onConfirm(reason.trim());
    if (ok) {
      setReason("");
      onOpenChange(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <form onSubmit={confirm} className="grid gap-4">
        <FormField label={requireReason ? reasonLabel : `${reasonLabel} (optional)`} htmlFor="reason-dialog-text">
          <Textarea
            id="reason-dialog-text"
            name="reason"
            required={requireReason}
            value={reason}
            maxLength={1000}
            onChange={(event) => setReason(event.target.value)}
          />
        </FormField>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Back
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            type="submit"
            loading={pending}
          >
            {pending ? "Saving…" : confirmLabel}
          </Button>
        </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
