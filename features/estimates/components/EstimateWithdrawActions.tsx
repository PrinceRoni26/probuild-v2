"use client";

import { useState } from "react";
import { discardEstimateAction, withdrawEstimateAction } from "@/actions/estimates";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/app/ConfirmDialog";
import { Notice } from "@/components/app/PageHeader";
import { useRunAction } from "@/components/app/useRunAction";

/** Estimate engineer: take back a submitted estimate before the CEO reviews it (D-032). */
export function EstimateWithdrawActions({ estimateId, version }: { estimateId: string; version: number }) {
  const [dialog, setDialog] = useState<null | "withdraw" | "cancel">(null);
  const { pending, run } = useRunAction();
  const target = { id: estimateId, version };
  const close = (open: boolean) => !open && setDialog(null);

  return (
    <div className="grid gap-2">
      <Notice>Sent by mistake or need to change something? Withdraw it before the CEO reviews it.</Notice>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => setDialog("withdraw")} disabled={pending}>Withdraw to edit</Button>
        <Button variant="ghost" onClick={() => setDialog("cancel")} disabled={pending}>Cancel estimate</Button>
      </div>
      <ConfirmDialog open={dialog === "withdraw"} onOpenChange={close} title="Withdraw this estimate?" pending={pending}
        description="It leaves the CEO's queue and goes back to draft so you can edit and submit it again."
        confirmLabel="Withdraw estimate"
        onConfirm={() => run(() => withdrawEstimateAction(target), { success: "Estimate withdrawn. It's a draft again." })} />
      <ConfirmDialog open={dialog === "cancel"} onOpenChange={close} title="Cancel this estimate?" pending={pending} destructive
        description="It leaves the CEO's queue and is kept in history as voided. You can start a new estimate afterwards."
        confirmLabel="Cancel estimate"
        onConfirm={() => run(() => discardEstimateAction(target), { success: "Estimate cancelled." })} />
    </div>
  );
}
