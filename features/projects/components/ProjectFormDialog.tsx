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
import type { PersonOption, ProjectRow } from "@/types/app";

const EMPTY: ProjectFormInput = {
  name: "", location: "", clientName: "", description: "", budgetCeiling: "",
  startDate: "", endDate: "", estimateEngineerId: "", vatMode: "exclusive", vatRate: "12",
};

function fromProject(project: ProjectRow): ProjectFormInput {
  return {
    name: project.name,
    location: project.location,
    clientName: project.client_name ?? "",
    description: project.description ?? "",
    budgetCeiling: Number(project.budget_ceiling).toFixed(2),
    startDate: project.start_date,
    endDate: project.end_date,
    estimateEngineerId: project.estimate_engineer_id,
    vatMode: project.vat_mode,
    vatRate: String(Number(project.vat_rate)),
  };
}

export function ProjectFormDialog({
  open,
  onOpenChange,
  engineers,
  project,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  engineers: PersonOption[];
  project?: ProjectRow;
}) {
  const [form, setForm] = useState<ProjectFormInput>(project ? fromProject(project) : EMPTY);
  const { pending, run } = useRunAction();
  const router = useRouter();
  const canChangeEngineer = !project || project.status === "planning";

  function set<K extends keyof ProjectFormInput>(key: K, value: ProjectFormInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const ok = project
      ? await run(() => updateProjectAction({ ...form, id: project.id, version: project.version }), {
          success: "Project updated.",
        })
      : await run(() => createProjectAction(form), {
          success: "Project created. The estimate engineer can start the estimate.",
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
          <DialogTitle>{project ? "Edit project" : "New project"}</DialogTitle>
        </DialogHeader>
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
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Budget ceiling (₱)" htmlFor="p-budget" hint="Highest contract price allowed">
              <Input id="p-budget" name="budgetCeiling" inputMode="decimal" data-kind="peso" value={String(form.budgetCeiling)} onChange={(e) => set("budgetCeiling", e.target.value)} required placeholder="0.00" />
            </FormField>
            <FormField label="Start date" htmlFor="p-start">
              <Input id="p-start" name="startDate" type="date" value={form.startDate} onChange={(e) => set("startDate", e.target.value)} required />
            </FormField>
            <FormField label="End date" htmlFor="p-end">
              <Input id="p-end" name="endDate" type="date" value={form.endDate} onChange={(e) => set("endDate", e.target.value)} min={form.startDate || undefined} required />
            </FormField>
          </div>
          <FormField
            label="Estimate engineer"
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
              <option value="">Choose an estimator…</option>
              {engineers.map((engineer) => (
                <option key={engineer.id} value={engineer.id}>{engineer.full_name}</option>
              ))}
            </NativeSelect>
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="VAT" htmlFor="p-vat-mode">
              <NativeSelect id="p-vat-mode" name="vatMode" value={form.vatMode} onChange={(e) => set("vatMode", e.target.value as ProjectFormInput["vatMode"])}>
                <option value="exclusive">VAT exclusive (added on top)</option>
                <option value="inclusive">VAT inclusive (already in prices)</option>
                <option value="none">No VAT</option>
              </NativeSelect>
            </FormField>
            <FormField label="VAT rate (%)" htmlFor="p-vat-rate">
              <Input id="p-vat-rate" name="vatRate" type="number" min={0} max={100} step="0.01" value={String(form.vatRate)}
                onChange={(e) => set("vatRate", e.target.value)} disabled={form.vatMode === "none"} required />
            </FormField>
          </div>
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
