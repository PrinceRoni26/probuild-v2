"use client";

import { useState } from "react";
import { reviewEstimateAction } from "@/actions/estimates";
import { Button } from "@/components/ui/button";
import { ReasonDialog } from "@/components/app/ReasonDialog";
import { useRunAction } from "@/components/app/useRunAction";
import { formatPeso } from "@/lib/money";

export function EstimateReviewActions({
  estimateId,
  version,
  totalCents,
  ceilingCents,
  replacesBaseline,
}: {
  estimateId: string;
  version: number;
  totalCents: number;
  ceilingCents: number;
  replacesBaseline: boolean;
}) {
  const [returnOpen, setReturnOpen] = useState(false);
  const { pending, run } = useRunAction();

  function approve() {
    const warnings = [
      totalCents > ceilingCents ? `The estimate (${formatPeso(totalCents)}) is above the budget ceiling (${formatPeso(ceilingCents)}).` : "",
      replacesBaseline ? "It will replace the current approved estimate." : "",
    ].filter(Boolean);
    if (!window.confirm([...warnings, "Approve this estimate as the project baseline?"].join("\n\n"))) return;
    run(() => reviewEstimateAction({ id: estimateId, version, decision: "approve" }), {
      success: "Estimate approved. You can now activate the project.",
    });
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button onClick={approve} disabled={pending}>Approve estimate</Button>
      <Button variant="outline" onClick={() => setReturnOpen(true)} disabled={pending}>Return to engineer</Button>
      <ReasonDialog
        open={returnOpen}
        onOpenChange={setReturnOpen}
        title="Return estimate"
        description="The estimate engineer will see your reason and can revise and resubmit."
        confirmLabel="Return estimate"
        requireReason
        pending={pending}
        onConfirm={(reason) =>
          run(() => reviewEstimateAction({ id: estimateId, version, decision: "return", reason }), {
            success: "Estimate returned to the engineer.",
          })
        }
      />
    </div>
  );
}
