"use client";

import { useState } from "react";
import { saveOvertimeAction } from "@/actions/overtime";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField, NativeSelect } from "@/components/app/FormField";
import { useRunAction } from "@/components/app/useRunAction";
import { manilaToday } from "@/lib/dates";
import { hoursLabel, overtimeHours } from "@/features/overtime/utils/overtime";
import type { OvertimeItem, ProjectOption } from "@/features/overtime/server/getOvertime";

/** File overtime, or fix and resend a returned request. Hours are shown as you type; the server decides. */
export function OvertimeDialog({ item, projects, onClose }: { item?: OvertimeItem; projects: ProjectOption[]; onClose: () => void }) {
  const [form, setForm] = useState({
    projectId: item?.project_id ?? "",
    workDate: item?.work_date ?? manilaToday(),
    start: item?.start_time.slice(0, 5) ?? "17:00",
    end: item?.end_time.slice(0, 5) ?? "20:00",
    reason: item?.reason ?? "",
  });
  const { pending, run } = useRunAction();
  const hours = overtimeHours(form.start, form.end);
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    run(() => saveOvertimeAction({
      id: item?.id ?? null, version: item?.version ?? null, projectId: form.projectId || null,
      workDate: form.workDate, start: form.start, end: form.end, reason: form.reason,
    }), { success: item ? "Overtime sent again to the CEO." : "Overtime sent to the CEO.", onSuccess: onClose });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{item ? `Fix overtime #${item.request_no}` : "File overtime"}</DialogTitle>
          <DialogDescription>The CEO approves it. You get a notice either way.</DialogDescription>
        </DialogHeader>
        <form id="overtime-form" onSubmit={submit} className="grid gap-4">
          {item?.return_reason ? <p className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">CEO: {item.return_reason}</p> : null}
          <FormField label="Date" htmlFor="ot-date">
            <Input id="ot-date" name="workDate" type="date" required value={form.workDate} onChange={set("workDate")} />
          </FormField>
          <div className="grid grid-cols-2 items-start gap-3">
            <FormField label="Start" htmlFor="ot-start">
              <Input id="ot-start" name="start" type="time" required value={form.start} onChange={set("start")} />
            </FormField>
            <FormField label="End" htmlFor="ot-end">
              <Input id="ot-end" name="end" type="time" required value={form.end} onChange={set("end")} />
            </FormField>
          </div>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {hours === null ? "Start and end must be different." : <>Total <strong className="text-foreground tabular-nums">{hoursLabel(hours)}</strong>{form.end < form.start ? " (ends the next day)" : ""}</>}
          </p>
          <FormField label="Project / site (optional)" htmlFor="ot-project">
            <NativeSelect id="ot-project" name="projectId" value={form.projectId} onChange={set("projectId")}>
              <option value="">Office / no project</option>
              {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
            </NativeSelect>
          </FormField>
          <FormField label="Reason" htmlFor="ot-reason">
            <Textarea id="ot-reason" name="reason" required maxLength={1000} rows={3} value={form.reason} onChange={set("reason")}
              placeholder="e.g. Slab pour ran late, stayed to finish curing cover." />
          </FormField>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="overtime-form" loading={pending} disabled={hours === null}>{item ? "Send again" : "Send to CEO"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
