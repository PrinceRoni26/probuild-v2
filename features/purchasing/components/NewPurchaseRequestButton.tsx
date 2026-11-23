"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PurchaseRequestDialog, type PlannedLineOption } from "@/features/purchasing/components/PurchaseRequestDialog";
import type { PersonOption } from "@/types/app";

export function NewPurchaseRequestButton({
  projectId, plannedLines, purchasers,
}: {
  projectId: string;
  plannedLines: PlannedLineOption[];
  purchasers: PersonOption[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus /> New purchase request
      </Button>
      {open ? (
        <PurchaseRequestDialog
          open
          onOpenChange={setOpen}
          mode={{ kind: "create", projectId, plannedLines }}
          purchasers={purchasers}
        />
      ) : null}
    </>
  );
}
