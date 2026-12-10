"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { eraseProjectAction, getEraseSummaryAction, type EraseSummary } from "@/actions/projects";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/app/FormField";
import { Notice } from "@/components/app/PageHeader";
import { formatPeso, toCents } from "@/lib/money";

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** The records the confirm dialog lists; only the ones that exist. */
function erasedList(summary: EraseSummary) {
  return [
    summary.estimates ? `${plural(summary.estimates, "estimate")} with ${plural(summary.lines, "line")}` : null,
    summary.requests ? plural(summary.requests, "purchase request") : null,
    summary.orders ? plural(summary.orders, "order") : null,
    summary.deliveries ? plural(summary.deliveries, "delivery record") : null,
    summary.payments ? `${plural(summary.payments, "supplier payment")} (${formatPeso(toCents(summary.paid))})` : null,
    summary.expenses ? `${plural(summary.expenses, "Accounting expense")} (${formatPeso(toCents(summary.expense_total))})` : null,
    summary.progress ? plural(summary.progress, "progress update") : null,
    summary.documents ? plural(summary.documents, "document") : null,
  ].filter((item): item is string => Boolean(item));
}

/**
 * Delete a project the estimator created (D-140): erases it and everything in it, at any stage.
 * The dialog lists what will be erased and asks for the project name.
 */
export function DeleteProjectButton({ projectId, projectName }: { projectId: string; projectName: string }) {
  const [open, setOpen] = useState(false);
  const [summary, setSummary] = useState<EraseSummary | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function openDialog() {
    setOpen(true);
    setTyped("");
    setSummary(null);
    const result = await getEraseSummaryAction(projectId);
    if (!result.ok) {
      toast.error(result.error);
      setOpen(false);
      return;
    }
    setSummary(result.data);
  }

  async function erase(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await eraseProjectAction({ id: projectId, confirmName: typed });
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

  const list = summary ? erasedList(summary) : [];
  const money = Boolean(summary && (summary.payments || summary.expenses));
  const matches = typed.trim() === projectName.trim();

  return (
    <>
      <Button variant="outline" className="border-danger/40 text-danger hover:bg-danger-soft hover:text-danger" onClick={openDialog}>
        <Trash2 /> Delete
      </Button>
      <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete {projectName}?</DialogTitle>
            <DialogDescription>This erases the project and everything in it. It cannot be undone.</DialogDescription>
          </DialogHeader>
          <form onSubmit={erase} className="grid gap-4">
            {!summary ? (
              <p className="text-sm text-muted-foreground">Checking what is in this project…</p>
            ) : list.length ? (
              <div className="grid gap-1 text-sm">
                <p className="font-medium">Also erased:</p>
                <ul className="list-disc pl-5">{list.map((item) => <li key={item}>{item}</li>)}</ul>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">The project has nothing in it yet.</p>
            )}
            {money ? (
              <Notice tone="danger">Supplier payments and Accounting expenses are erased too, so Accounting&apos;s totals will change.</Notice>
            ) : null}
            <FormField label={`Type the project name to confirm: ${projectName}`} htmlFor="erase-name">
              <Input id="erase-name" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} disabled={!summary} />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
              <Button type="submit" variant="destructive" loading={busy} disabled={!summary || !matches}>Delete for good</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
