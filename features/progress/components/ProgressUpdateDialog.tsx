"use client";

import { useState } from "react";
import { createProgressUpdateAction, updateProgressUpdateAction } from "@/actions/progress";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/app/FormField";
import { useRunAction } from "@/components/app/useRunAction";
import { manilaToday } from "@/lib/dates";
import type { ProgressUpdateRow } from "@/types/app";

export function ProgressUpdateDialog({
  open, onOpenChange, projectId, update, lastPercent,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  update?: ProgressUpdateRow;
  lastPercent: number | null;
}) {
  const [progressDate, setProgressDate] = useState(update?.progress_date ?? manilaToday());
  const [overallPercent, setOverallPercent] = useState(update ? String(Number(update.overall_percent)) : String(lastPercent ?? ""));
  const [summary, setSummary] = useState(update?.summary ?? "");
  const [remarks, setRemarks] = useState(update?.remarks ?? "");
  const { pending, run } = useRunAction();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const fields = { progressDate, overallPercent, summary, remarks };
    const ok = update
      ? await run(() => updateProgressUpdateAction({ ...fields, id: update.id, version: update.version }), { success: "Progress update saved." })
      : await run(() => createProgressUpdateAction({ ...fields, projectId }), { success: "Progress update posted." });
    if (ok) onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{update ? "Edit progress update" : "Post progress update"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Date" htmlFor="pg-date">
              <Input id="pg-date" name="progressDate" type="date" max={manilaToday()} value={progressDate} onChange={(e) => setProgressDate(e.target.value)} required />
            </FormField>
            <FormField label="Overall progress (%)" htmlFor="pg-percent">
              <Input id="pg-percent" name="overallPercent" type="number" min={0} max={100} step="0.01" value={overallPercent} onChange={(e) => setOverallPercent(e.target.value)} required />
            </FormField>
          </div>
          <FormField label="Work completed" htmlFor="pg-summary">
            <Textarea id="pg-summary" name="summary" value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={1000} required />
          </FormField>
          <FormField label="Remarks (optional)" htmlFor="pg-remarks">
            <Textarea id="pg-remarks" name="remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={600} />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
            <Button type="submit" loading={pending}>{pending ? "Saving…" : update ? "Save" : "Post update"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
