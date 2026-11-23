"use client";

import { useState } from "react";
import Link from "next/link";
import { reviewPurchaseOrderAction, reviewPurchaseRequestAction } from "@/actions/purchasing";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Notice } from "@/components/app/PageHeader";
import { ReasonDialog } from "@/components/app/ReasonDialog";
import { useRunAction } from "@/components/app/useRunAction";
import { formatPeso } from "@/lib/money";
import type { DecisionItem } from "@/features/dashboard/utils/decisions";
import { BudgetImpactBar } from "@/features/dashboard/components/BudgetImpactBar";

function review(item: DecisionItem, decision: "approve" | "return", reason?: string) {
  const input = { ...item.target!, decision, reason };
  return item.kind === "price" ? reviewPurchaseOrderAction(input) : reviewPurchaseRequestAction(input);
}

const amountText = (item: DecisionItem) => (item.amountCents === null ? "" : `${item.approx ? "≈ " : ""}${formatPeso(item.amountCents)}`);

/** Short confirm sheet: what is approved, for how much, and what it does to the budget. */
function ApproveSheet({ item, open, onOpenChange }: { item: DecisionItem; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { pending, run } = useRunAction();
  const what = item.kind === "price" ? "price" : "request";
  async function approve() {
    const ok = await run(() => review(item, "approve"), {
      success: item.kind === "price" ? "Price approved. The purchaser can pay." : "Request approved. The purchaser can order it.",
    });
    if (ok) onOpenChange(false);
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Approve this {what}?</DialogTitle>
          <DialogDescription>{item.title} · {item.projectName}</DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          {item.facts.slice(0, 4).map((fact) => (
            <div key={fact.label}><dt className="text-xs text-muted-foreground">{fact.label}</dt><dd className="font-medium">{fact.value}</dd></div>
          ))}
        </dl>
        {item.flag.tone === "danger" ? <Notice tone="warning">{item.why}</Notice> : null}
        {item.budget ? <BudgetImpactBar budget={item.budget} /> : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>Not yet</Button>
          <Button onClick={approve} disabled={pending}>{pending ? "Approving…" : `Approve ${amountText(item)}`}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Approve / return controls. `panel` (desktop detail): return reason typed inline.
 * `card` (mobile): two buttons, return opens a reason dialog.
 */
export function DecisionActions({ item, layout }: { item: DecisionItem; layout: "panel" | "card" }) {
  const [sheet, setSheet] = useState(false);
  const [returning, setReturning] = useState(false);
  const [reason, setReason] = useState("");
  const { pending, run } = useRunAction();
  const back = item.kind === "price" ? "purchaser" : "site engineer";

  if (!item.target) {
    return (
      <Link href={item.openHref} className={buttonVariants({ size: "lg", className: "h-11 w-full text-base" })}>
        {item.openLabel}
      </Link>
    );
  }
  if (!item.projectActive) {
    return <Notice tone="warning">{item.projectName} is not active. Approvals resume when it is active again.</Notice>;
  }

  const sendBack = (text: string) =>
    run(() => review(item, "return", text), { success: `Returned to the ${back}.`, onSuccess: () => setReason("") });

  if (layout === "card") {
    return (
      <>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" className="h-11 border-danger/60 text-danger hover:bg-danger-soft hover:text-danger" onClick={() => setReturning(true)}>Return</Button>
          <Button className="h-11" onClick={() => setSheet(true)}>Approve</Button>
        </div>
        <ApproveSheet item={item} open={sheet} onOpenChange={setSheet} />
        <ReasonDialog open={returning} onOpenChange={setReturning} title={`Return to the ${back}`} requireReason pending={pending}
          description="Say what to change, e.g. get one more quote." confirmLabel="Return" onConfirm={sendBack} />
      </>
    );
  }

  return (
    <div className="grid gap-3">
      <Button size="lg" className="h-11 w-full text-base" onClick={() => setSheet(true)}>
        Approve {item.kind === "price" ? "price" : "request"} · {amountText(item)}
      </Button>
      <label htmlFor={`return-${item.key}`} className="text-sm font-medium">Reason for returning (required)</label>
      <Textarea id={`return-${item.key}`} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={1000}
        placeholder="Say what to change, e.g. get one more quote." />
      <Button variant="outline" className="h-10 border-danger/60 text-danger hover:bg-danger-soft hover:text-danger"
        disabled={pending || reason.trim().length === 0} onClick={() => sendBack(reason.trim())}>
        Return {item.kind === "price" ? "price" : "request"} to the {back}
      </Button>
      <ApproveSheet item={item} open={sheet} onOpenChange={setSheet} />
    </div>
  );
}
