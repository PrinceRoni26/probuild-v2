"use client";

import { useState } from "react";
import Link from "next/link";
import { reviewPurchaseOrderAction, reviewPurchaseRequestAction } from "@/actions/purchasing";
import { reviewExpenseAction } from "@/actions/accounting";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/app/FormField";
import { Notice } from "@/components/app/PageHeader";
import { ReasonDialog } from "@/components/app/ReasonDialog";
import { useRunAction } from "@/components/app/useRunAction";
import { formatPeso } from "@/lib/money";
import type { DecisionItem } from "@/features/dashboard/utils/decisions";
import { BudgetImpactBar } from "@/features/dashboard/components/BudgetImpactBar";

function review(item: DecisionItem, decision: "approve" | "return", reason?: string) {
  const input = { ...item.target!, decision, reason };
  if (item.kind === "expense") return reviewExpenseAction(input);
  return item.kind === "price" ? reviewPurchaseOrderAction(input) : reviewPurchaseRequestAction(input);
}

const WHAT: Record<DecisionItem["kind"], string> = { price: "price", request: "request", estimate: "estimate", expense: "expense" };
const BACK_TO: Record<DecisionItem["kind"], string> = { price: "purchaser", request: "site engineer", estimate: "estimate engineer", expense: "Accounting" };
const APPROVED: Record<DecisionItem["kind"], string> = {
  price: "Price approved. The purchaser can upload the PO.",
  request: "Request approved. The purchaser can order it.",
  estimate: "Estimate approved.",
  expense: "Expense approved. It now counts in cost tracking.",
};

const amountText = (item: DecisionItem) => (item.amountCents === null ? "" : `${item.approx ? "≈ " : ""}${formatPeso(item.amountCents)}`);

/** Short confirm sheet: what is approved, for how much, and what it does to the budget. */
function ApproveSheet({ item, open, onOpenChange }: { item: DecisionItem; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { pending, run } = useRunAction();
  const what = WHAT[item.kind];
  async function approve() {
    const ok = await run(() => review(item, "approve"), { success: APPROVED[item.kind] });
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
          <Button onClick={approve} loading={pending}>{pending ? "Approving…" : `Approve ${amountText(item)}`}</Button>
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
  const back = BACK_TO[item.kind];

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
    run(() => review(item, "return", text), { success: `Returned to ${item.kind === "expense" ? "" : "the "}${back}.`, onSuccess: () => setReason("") });

  if (layout === "card") {
    return (
      <>
        {/* Phones: Approve only; Return is in "See details", with its reason box (D-114). */}
        <div className="grid gap-2 sm:grid-cols-2">
          <Button variant="outline" className="h-11 border-danger/60 text-danger hover:bg-danger-soft hover:text-danger max-sm:hidden" onClick={() => setReturning(true)}>Return</Button>
          <Button className="h-11" onClick={() => setSheet(true)}>Approve</Button>
        </div>
        <ApproveSheet item={item} open={sheet} onOpenChange={setSheet} />
        <ReasonDialog open={returning} onOpenChange={setReturning} title={`Return to ${item.kind === "expense" ? "" : "the "}${back}`} requireReason pending={pending}
          description={item.kind === "expense" ? "Say what to fix, e.g. attach the signed payroll." : "Say what to change, e.g. get one more quote."}
          confirmLabel="Return" onConfirm={sendBack} />
      </>
    );
  }

  return (
    <div className="grid gap-3">
      <Button size="lg" className="h-11 w-full text-base" onClick={() => setSheet(true)}>
        Approve {WHAT[item.kind]}{amountText(item) ? ` · ${amountText(item)}` : ""}
      </Button>
      <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); void sendBack(reason.trim()); }}>
        <FormField label="Reason for returning (required)" htmlFor={`return-${item.key}`}>
          <Textarea id={`return-${item.key}`} name="reason" required value={reason} onChange={(event) => setReason(event.target.value)} maxLength={1000}
            placeholder={item.kind === "expense" ? "Say what to fix, e.g. attach the signed payroll." : "Say what to change, e.g. get one more quote."} />
        </FormField>
        <Button type="submit" variant="outline" className="h-10 border-danger/60 text-danger hover:bg-danger-soft hover:text-danger" disabled={pending}>
          Return {WHAT[item.kind]} to {item.kind === "expense" ? "" : "the "}{back}
        </Button>
      </form>
      <ApproveSheet item={item} open={sheet} onOpenChange={setSheet} />
    </div>
  );
}
