"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { PlanLine } from "@/features/purchasing/utils/materialPlan";
import { DeliveryDialog } from "@/features/purchasing/components/DeliveryDialog";
import { PurchaseRequestDialog, type PlannedLineOption } from "@/features/purchasing/components/PurchaseRequestDialog";
import type { PersonOption } from "@/types/app";

/** The one action on a material line for the site engineer. */
export function MaterialLineAction({
  line, projectId, projectName, plannedLines, purchasers, canAct,
}: {
  line: PlanLine;
  projectId: string;
  projectName: string;
  plannedLines: PlannedLineOption[];
  purchasers: PersonOption[];
  canAct: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { action } = line;
  const close = (next: boolean) => setOpen(next);

  if (!canAct || action.kind === "none" || action.kind === "waiting") {
    return <span className="text-sm text-muted-foreground">{action.kind === "waiting" ? "Waiting" : "—"}</span>;
  }

  if (action.kind === "record") {
    return (
      <>
        <Button className="h-10" onClick={() => setOpen(true)}>Record delivery<span className="sr-only">: {line.name}</span></Button>
        {open ? (
          <DeliveryDialog open onOpenChange={close} order={action.order} unit={action.request.unit} itemName={action.request.item_name}
            projectName={projectName} neededBy={action.request.needed_by} />
        ) : null}
      </>
    );
  }

  const label = action.kind === "revise" ? "Revise request" : action.more ? "Request more" : "Request";
  return (
    <>
      <Button variant="outline" className="h-10 border-primary text-primary hover:bg-brand-soft hover:text-primary" onClick={() => setOpen(true)}>
        {label}<span className="sr-only">: {line.name}</span>
      </Button>
      {open && action.kind === "revise" ? (
        <PurchaseRequestDialog open onOpenChange={close} purchasers={purchasers} mode={{ kind: "resubmit", request: action.request, plannedLines }} />
      ) : null}
      {open && action.kind === "request" ? (
        <PurchaseRequestDialog open onOpenChange={close} purchasers={purchasers}
          mode={{ kind: "create", projectId, projectName, plannedLines,
            preset: line.plannedLine ? { estimateItemId: line.plannedLine.id, itemName: line.name, unit: line.unit } : { estimateItemId: null, itemName: line.name, unit: line.unit } }} />
      ) : null}
    </>
  );
}
