"use client";

import { useState } from "react";
import { activateProjectAction, setProjectStatusAction } from "@/actions/projects";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { FormField, NativeSelect } from "@/components/app/FormField";
import { useRunAction } from "@/components/app/useRunAction";
import { useConfirm } from "@/components/app/useConfirm";
import { ProjectFormDialog } from "@/features/projects/components/ProjectFormDialog";
import type { PersonOption, ProjectRow, ProjectStatus } from "@/types/app";

type StatusMove = { to: Exclude<ProjectStatus, "planning">; label: string; confirm: string };

const STATUS_MOVES: Partial<Record<ProjectStatus, StatusMove[]>> = {
  active: [
    { to: "on_hold", label: "Put on hold", confirm: "Put this project on hold? New purchase requests and approvals stop until it resumes." },
    { to: "completed", label: "Mark completed", confirm: "Mark this project completed? All purchases must be received or cancelled." },
  ],
  on_hold: [
    { to: "active", label: "Resume", confirm: "Resume this project?" },
    { to: "completed", label: "Mark completed", confirm: "Mark this project completed? All purchases must be received or cancelled." },
  ],
  completed: [{ to: "archived", label: "Archive", confirm: "Archive this project? It will be hidden from the project list." }],
};

/** CEO-only controls: edit, activate (with site engineer), and status changes. */
export function ProjectActions({ project, estimators, siteEngineers }: { project: ProjectRow; estimators: PersonOption[]; siteEngineers: PersonOption[] }) {
  const [editOpen, setEditOpen] = useState(false);
  const [activateOpen, setActivateOpen] = useState(false);
  const [siteEngineerId, setSiteEngineerId] = useState(project.site_engineer_id ?? "");
  const { pending, run, isRunning } = useRunAction();
  const { confirm, confirmDialog } = useConfirm();
  const [movingTo, setMovingTo] = useState<string | null>(null);

  async function activate(event: React.FormEvent) {
    event.preventDefault();
    const ok = await run(
      () => activateProjectAction({ id: project.id, version: project.version, siteEngineerId }),
      { success: "Project activated. The site engineer can now request purchases.", key: "activate" },
    );
    if (ok) setActivateOpen(false);
  }

  async function move(step: StatusMove) {
    if (!(await confirm({ title: `${step.label}?`, description: step.confirm, confirmLabel: step.label, destructive: step.to === "archived" }))) return;
    setMovingTo(step.to);
    run(() => setProjectStatusAction({ id: project.id, version: project.version, status: step.to }), {
      success: "Project status updated.",
    });
  }

  const canEdit = !["completed", "archived"].includes(project.status);

  return (
    <div className="flex flex-wrap gap-2">
      {/* Shown only once the estimate is approved: approving can activate in the same step (D-052). */}
      {project.status === "planning" && project.approved_estimate_id ? (
        <Button disabled={pending} onClick={() => setActivateOpen(true)}>
          Activate project
        </Button>
      ) : null}
      {(STATUS_MOVES[project.status] ?? []).map((step) => (
        <Button key={step.to} variant="outline" onClick={() => move(step)} loading={pending && movingTo === step.to} disabled={pending}>
          {step.label}
        </Button>
      ))}
      {canEdit ? (
        <Button variant="outline" onClick={() => setEditOpen(true)} disabled={pending}>Edit</Button>
      ) : null}

      <ProjectFormDialog key={project.version} open={editOpen} onOpenChange={setEditOpen} engineers={estimators} project={project} />

      <Dialog open={activateOpen} onOpenChange={setActivateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Activate project</DialogTitle>
            <DialogDescription>
              The approved estimate becomes the project baseline. Choose the site engineer who will run the project.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={activate} className="grid gap-4">
          <FormField label="Site engineer" htmlFor="site-engineer">
            <NativeSelect id="site-engineer" name="siteEngineerId" required value={siteEngineerId ?? ""} onChange={(e) => setSiteEngineerId(e.target.value)}>
              <option value="">Choose a site engineer…</option>
              {siteEngineers.map((engineer) => (
                <option key={engineer.id} value={engineer.id}>{engineer.full_name}</option>
              ))}
            </NativeSelect>
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setActivateOpen(false)} disabled={pending}>Cancel</Button>
            <Button type="submit" loading={isRunning("activate")}>{isRunning("activate") ? "Activating…" : "Activate"}</Button>
          </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {confirmDialog}
    </div>
  );
}
