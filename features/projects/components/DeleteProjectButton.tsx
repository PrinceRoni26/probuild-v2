"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { eraseProjectAction } from "@/actions/projects";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * Delete a project the estimator created (D-140): erases it and everything in it, at any stage.
 * One steady confirm (owner, 2026-12-11): no list to load and no name to type; Delete spins while it works.
 */
export function DeleteProjectButton({ projectId, projectName }: { projectId: string; projectName: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function erase() {
    setBusy(true);
    // The database still checks the exact project name.
    const result = await eraseProjectAction({ id: projectId, confirmName: projectName });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(`Deleted ${projectName}.`);
    setOpen(false);
    router.replace("/projects");
    router.refresh();
  }

  return (
    <>
      <Button variant="outline" className="border-danger/40 text-danger hover:bg-danger-soft hover:text-danger" onClick={() => setOpen(true)}>
        <Trash2 /> Delete
      </Button>
      <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader className="pr-8">
            <DialogTitle>Delete {projectName}?</DialogTitle>
            <DialogDescription>
              This erases the project and everything in it: its estimate, purchases, payments, expenses and documents. It cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
            <Button type="button" variant="destructive" loading={busy} onClick={erase}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
