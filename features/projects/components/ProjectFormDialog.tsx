"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createProjectAction, updateProjectAction, type ProjectFormInput } from "@/actions/projects";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField, NativeSelect } from "@/components/app/FormField";
import { useRunAction } from "@/components/app/useRunAction";
import { Notice } from "@/components/app/PageHeader";
import { TourSlot } from "@/features/tutorial/components/TourSlot";
import type { PersonOption, ProjectRow } from "@/types/app";

const EMPTY: ProjectFormInput = {
  name: "", location: "", clientName: "", description: "", startDate: "", endDate: "", estimateEngineerId: "",
};

function fromProject(project: ProjectRow): ProjectFormInput {
  return {
    name: project.name,
    location: project.location,
    clientName: project.client_name ?? "",
    description: project.description ?? "",
    startDate: project.start_date ?? "",
    endDate: project.end_date ?? "",
    estimateEngineerId: project.estimate_engineer_id,
  };
}

export function ProjectFormDialog({
  open,
  onOpenChange,
  engineers = [],
  project,
  practice = false,
}: {
  /** Creates a practice project for the tutorial (D-139). */
  practice?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Estimators to choose from. Given only to the CEO, who alone may change the estimator (D-128). */
  engineers?: PersonOption[];
  project?: ProjectRow;
}) {
  const [form, setForm] = useState<ProjectFormInput>(project ? fromProject(project) : EMPTY);
  const { pending, run } = useRunAction();
  const router = useRouter();
  const showEngineer = Boolean(project) && engineers.length > 0;
  const canChangeEngineer = project?.status === "planning";

  function set<K extends keyof ProjectFormInput>(key: K, value: ProjectFormInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const ok = project
      ? await run(() => updateProjectAction({ ...form, id: project.id, version: project.version }), {
          success: "Project updated.",
        })
      : await run(() => createProjectAction({ ...form, practice }), {
          success: practice ? "Practice project created. Only you can see it." : "Project created. You can start the estimate.",
          onSuccess: (data) => router.push(`/projects/${data.projectId}`),
        });
    if (ok) {
      if (!project) setForm(EMPTY);
      onOpenChange(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{project ? "Edit project" : practice ? "New practice project" : "New project"}</DialogTitle>
        </DialogHeader>
        <TourSlot id="project-form" />
        {practice && !project ? (
          <Notice>Practice project for the tutorial: only you can see it, and nothing is sent to the CEO.</Notice>
        ) : null}
        <form onSubmit={submit} className="grid gap-3">
          <FormField label="Project name" htmlFor="p-name">
            <Input id="p-name" name="name" value={form.name} onChange={(e) => set("name", e.target.value)} required maxLength={200} />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Location" htmlFor="p-location">
              <Input id="p-location" name="location" value={form.location} onChange={(e) => set("location", e.target.value)} required maxLength={300} />
            </FormField>
            <FormField label="Client (optional)" htmlFor="p-client">
              <Input id="p-client" name="clientName" value={form.clientName ?? ""} onChange={(e) => set("clientName", e.target.value)} maxLength={200} />
            </FormField>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Start date (optional)" htmlFor="p-start">
              <Input id="p-start" name="startDate" type="date" value={form.startDate ?? ""} onChange={(e) => set("startDate", e.target.value)} />
            </FormField>
            <FormField label="End date (optional)" htmlFor="p-end">
              <Input id="p-end" name="endDate" type="date" value={form.endDate ?? ""} onChange={(e) => set("endDate", e.target.value)} min={form.startDate || undefined} />
            </FormField>
          </div>
          {showEngineer ? (
            <FormField
              label="Estimator"
              htmlFor="p-engineer"
              hint={canChangeEngineer ? "Builds the cost estimate while the project is in planning." : "Can only change during planning."}
            >
              <NativeSelect
                id="p-engineer"
                name="estimateEngineerId"
                value={form.estimateEngineerId}
                onChange={(e) => set("estimateEngineerId", e.target.value)}
                disabled={!canChangeEngineer}
                required
              >
                {engineers.map((engineer) => (
                  <option key={engineer.id} value={engineer.id}>{engineer.full_name}</option>
                ))}
              </NativeSelect>
            </FormField>
          ) : null}
          <FormField label="Description (optional)" htmlFor="p-description">
            <Textarea id="p-description" name="description" value={form.description ?? ""} onChange={(e) => set("description", e.target.value)} maxLength={2000} />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
            <Button type="submit" loading={pending}>{pending ? "Saving…" : project ? "Save changes" : "Create project"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
