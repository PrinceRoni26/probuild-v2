"use client";

import { useState } from "react";
import { reviewEstimateAction } from "@/actions/estimates";
import { activateProjectAction } from "@/actions/projects";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { FormField, NativeSelect } from "@/components/app/FormField";
import { Notice } from "@/components/app/PageHeader";
import { ReasonDialog } from "@/components/app/ReasonDialog";
import { useRunAction } from "@/components/app/useRunAction";
import { formatPeso } from "@/lib/money";
import type { PersonOption } from "@/types/app";

/**
 * CEO review of a submitted estimate. Approving a planning project's estimate also
 * activates the project in the same dialog (D-052): pick the site engineer, then one
 * click approves the baseline and starts the project. "Approve only" keeps it in planning.
 */
export function EstimateReviewActions({
  estimateId,
  version,
  totalCents,
  ceilingCents,
  replacesBaseline,
  engineers,
  defaultSiteEngineerId,
}: {
  estimateId: string;
  version: number;
  totalCents: number;
  ceilingCents: number;
  replacesBaseline: boolean;
  engineers: PersonOption[];
  defaultSiteEngineerId: string | null;
}) {
  const [approveOpen, setApproveOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [siteEngineerId, setSiteEngineerId] = useState(defaultSiteEngineerId ?? "");
  const { pending, run, isRunning } = useRunAction();
  const overCeiling = totalCents > ceilingCents;

  async function approve(activate: boolean) {
    const project: { id: string | null; version: number | null } = { id: null, version: null };
    const approved = await run(() => reviewEstimateAction({ id: estimateId, version, decision: "approve" }), {
      success: activate ? undefined : "Estimate approved. Activate the project when you are ready.",
      onSuccess: (data) => {
        project.id = data.projectId;
        project.version = data.projectVersion;
      },
      key: activate ? "approve-activate" : "approve",
    });
    if (!approved) return;
    const { id: projectId, version: projectVersion } = project;
    if (activate && projectId && projectVersion) {
      const activated = await run(() => activateProjectAction({ id: projectId, version: projectVersion, siteEngineerId }), {
        success: "Estimate approved and project activated. The site engineer can now request purchases.",
        key: "approve-activate",
      });
      if (!activated) return; // the estimate stays approved; "Activate project" is still on the page
    }
    setApproveOpen(false);
  }

  function submitApprove(event: React.FormEvent) {
    event.preventDefault();
    void approve(true);
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => setApproveOpen(true)} disabled={pending}>Approve estimate</Button>
      <Button variant="outline" onClick={() => setReturnOpen(true)} disabled={pending}>Return to engineer</Button>

      <Dialog open={approveOpen} onOpenChange={(open) => !pending && setApproveOpen(open)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Approve and start the project</DialogTitle>
            <DialogDescription>
              {formatPeso(totalCents)} becomes the project baseline. Choose the site engineer to start work now.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitApprove} className="grid gap-4">
            {overCeiling ? (
              <Notice tone="warning">The estimate is above the budget ceiling of {formatPeso(ceilingCents)}.</Notice>
            ) : null}
            {replacesBaseline ? <Notice tone="warning">It replaces the current approved estimate.</Notice> : null}
            <FormField label="Site engineer" htmlFor="approve-site-engineer" hint="Runs the site: requests materials and records deliveries.">
              <NativeSelect id="approve-site-engineer" name="siteEngineerId" required value={siteEngineerId}
                onChange={(event) => setSiteEngineerId(event.target.value)}>
                <option value="">Choose an engineer…</option>
                {engineers.map((engineer) => <option key={engineer.id} value={engineer.id}>{engineer.full_name}</option>)}
              </NativeSelect>
            </FormField>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => approve(false)} loading={isRunning("approve")} disabled={pending}>
                Approve only
              </Button>
              <Button type="submit" loading={isRunning("approve-activate")} disabled={pending}>
                {isRunning("approve-activate") ? "Starting…" : "Approve and activate"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ReasonDialog
        open={returnOpen}
        onOpenChange={setReturnOpen}
        title="Return estimate"
        description="The estimate engineer will see your reason and can revise and resubmit."
        confirmLabel="Return estimate"
        requireReason
        pending={isRunning("return")}
        onConfirm={(reason) =>
          run(() => reviewEstimateAction({ id: estimateId, version, decision: "return", reason }), {
            success: "Estimate returned to the engineer.",
            key: "return",
          })
        }
      />
    </div>
  );
}
