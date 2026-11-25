"use client";
import { withGmeaEntrySession } from "@/features/gmea-forms/components/GmeaEntrySession";
import { useState } from "react";
import type {
  ContractPaymentTermInput,
  GmeaProject,
  ProjectDetailsInput,
} from "@/features/gmea-projects/types";
import { useGmeaMutation } from "@/features/gmea-projects/hooks/useGmeaMutation";
import { buildPaymentTerms, recalculatePercentageTerms } from "@/features/gmea-projects/utils/paymentTerms";
import { projectContractBreakdown } from "@/features/gmea-projects/utils/gmeaCalculations";
import {
  DEFAULT_PROJECT_COLOR,
  workbookColorForProjectTitle,
} from "@/features/gmea-projects/utils/projectAppearance";
import GmeaDialog from "@/features/gmea-projects/components/GmeaDialog";
import { MoneyField, TextField } from "@/features/gmea-projects/components/GmeaFields";
import GmeaPaymentTermsEditor from "@/features/gmea-projects/components/GmeaPaymentTermsEditor";
import GmeaProjectColorField from "@/features/gmea-projects/components/GmeaProjectColorField";
import GmeaContractTaxFields from "@/features/gmea-projects/components/GmeaContractTaxFields";
import GmeaSavedInput from "@/features/gmea-inputs/components/GmeaSavedInput";
import { inputClass } from "@/features/gmea-projects/utils/gmeaConstants";

function GmeaProjectForm({
  project,
  onClose,
}: {
  project?: GmeaProject;
  onClose: () => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [form, setForm] = useState<ProjectDetailsInput>(
    project ? {
      title: project.title ?? project.name ?? "",
      name: project.name ?? "",
      color: project.color ?? DEFAULT_PROJECT_COLOR,
      client: project.client ?? "",
      location: project.location ?? "",
      duration: project.duration ?? "",
    } : {
      title: "",
      name: "",
      color: DEFAULT_PROJECT_COLOR,
      client: "",
      location: "",
      duration: "",
    },
  );
  const [contractAmount, setContractAmount] = useState(0);
  const [taxEnabled, setTaxEnabled] = useState(false);
  const [taxRate, setTaxRate] = useState(0);
  const [terms, setTerms] = useState<ContractPaymentTermInput[]>(() =>
    project ? [] : buildPaymentTerms("80-20", 0),
  );
  const save = useGmeaMutation(project);
  const totalContract = projectContractBreakdown({
    contract_amount: contractAmount,
    tax_rate: taxEnabled ? taxRate : 0,
  }).totalContract;
  function updateTax(nextRate: number) {
    setTaxRate(nextRate);
    const nextTotal = projectContractBreakdown({
      contract_amount: contractAmount,
      tax_rate: nextRate,
    }).totalContract;
    setTerms((current) => recalculatePercentageTerms(current, nextTotal));
  }
  function update<K extends keyof ProjectDetailsInput>(
    key: K,
    value: ProjectDetailsInput[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }
  return (
    <GmeaDialog
      title={project ? "Edit project" : "New GMEA project"}
      description={project
        ? "Update the project information."
        : step === 1
          ? "Step 1 of 2 · Project details"
          : "Step 2 of 2 · Contract and payment schedule"}
      onClose={onClose}
      onAdvance={!project && step === 1 ? () => setStep(2) : undefined}
      onSave={project || step === 2 ? () =>
        project
          ? save({ kind: "project_details", value: form })
          : save({
              kind: "create_project",
              value: {
                details: form,
                contract: {
                  contract_amount: contractAmount,
                  tax_rate: taxEnabled ? taxRate : 0,
                  payment_terms: terms,
                },
              },
            })
        : undefined}
      saveLabel={project ? "Save changes" : step === 1 ? "Continue" : "Create project"}
      secondaryLabel={!project && step === 2 ? "Back" : "Cancel"}
      onSecondary={!project && step === 2 ? () => setStep(1) : undefined}
      wide={!project}
    >
      {(project || step === 1) && (
      <div className="grid gap-4 md:grid-cols-2">
        <TextField
          label="Name *"
          required
          placeholder="e.g. MARAMAG"
          maxLength={100}
          value={form.title}
          onChange={(event) => {
            const title = event.target.value;
            const workbookColor = workbookColorForProjectTitle(title);
            setForm((current) => ({
              ...current,
              title,
              color: workbookColor ?? current.color,
            }));
          }}
        />
        <TextField
          label="Project name *"
          required
          maxLength={200}
          value={form.name}
          onChange={(e) => update("name", e.target.value)}
        />
        <GmeaSavedInput field="clients" label="Client" controlClassName={inputClass} fieldClassName="space-y-1.5 text-sm font-medium text-slate-700" maxLength={200} value={form.client} onChange={value => update("client", value)} />
        <GmeaSavedInput field="locations" label="Address *" controlClassName={inputClass} fieldClassName="space-y-1.5 text-sm font-medium text-slate-700" required maxLength={300} value={form.location} onChange={value => update("location", value)} />
        <TextField
          label="Duration"
          placeholder="e.g. 7 days"
          maxLength={100}
          value={form.duration}
          onChange={(e) => update("duration", e.target.value)}
        />
        <div className="md:col-span-2">
          <GmeaProjectColorField
            value={form.color}
            onChange={(color) => update("color", color)}
          />
        </div>
      </div>
      )}
      {!project && step === 2 && (
        <div className="space-y-5">
          <MoneyField
            label="Contract amount (PHP) *"
            required
            value={contractAmount}
            onValueChange={(value) => {
              setContractAmount(value);
              const nextTotal = projectContractBreakdown({
                contract_amount: value,
                tax_rate: taxEnabled ? taxRate : 0,
              }).totalContract;
              setTerms((current) => recalculatePercentageTerms(current, nextTotal));
            }}
          />
          <GmeaContractTaxFields
            enabled={taxEnabled}
            baseAmount={contractAmount}
            taxRate={taxRate}
            onEnabledChange={(enabled) => {
              setTaxEnabled(enabled);
              updateTax(enabled ? (taxRate || 12) : 0);
            }}
            onTaxRateChange={updateTax}
          />
          <GmeaPaymentTermsEditor
            contractAmount={totalContract}
            terms={terms}
            onChange={setTerms}
          />
        </div>
      )}
    </GmeaDialog>
  );
}

export default withGmeaEntrySession(GmeaProjectForm, ["project"]);
