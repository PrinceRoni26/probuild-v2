"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { runAction, throwIfRpcError, UserError } from "@/lib/actionResult";
import { id, isoDate, optionalText, pesoAmount, requiredText, version } from "@/lib/validation";

const projectFields = z
  .object({
    name: requiredText("Project name", 200),
    location: requiredText("Location", 300),
    clientName: optionalText("Client", 200),
    description: optionalText("Description", 2000),
    budgetCeiling: pesoAmount("Budget ceiling"),
    startDate: isoDate("Start date"),
    endDate: isoDate("End date"),
    estimateEngineerId: z.uuid({ message: "Choose the estimate engineer." }),
    vatMode: z.enum(["none", "exclusive", "inclusive"], { message: "Choose how VAT applies." }),
    vatRate: z.coerce.number({ message: "Enter the VAT rate." }).min(0, "VAT rate cannot be negative.").max(100, "VAT rate cannot exceed 100%."),
  })
  .refine((value) => value.endDate >= value.startDate, {
    message: "End date cannot be before the start date.",
  });

export type ProjectFormInput = z.input<typeof projectFields>;

export async function createProjectAction(input: ProjectFormInput) {
  return runAction(["ceo"], async () => {
    const value = projectFields.parse(input);
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("create_project", {
      p_name: value.name,
      p_location: value.location,
      p_client_name: value.clientName ?? "",
      p_description: value.description ?? "",
      p_budget_ceiling: value.budgetCeiling,
      p_start_date: value.startDate,
      p_end_date: value.endDate,
      p_estimate_engineer_id: value.estimateEngineerId,
      p_vat_mode: value.vatMode,
      p_vat_rate: value.vatRate,
    });
    throwIfRpcError(error);
    return { projectId: data as string };
  });
}

export async function updateProjectAction(input: ProjectFormInput & { id: string; version: number }) {
  return runAction(["ceo"], async () => {
    const value = projectFields.parse(input);
    const target = z.object({ id, version }).parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("update_project", {
      p_id: target.id,
      p_version: target.version,
      p_name: value.name,
      p_location: value.location,
      p_client_name: value.clientName ?? "",
      p_description: value.description ?? "",
      p_budget_ceiling: value.budgetCeiling,
      p_start_date: value.startDate,
      p_end_date: value.endDate,
      p_estimate_engineer_id: value.estimateEngineerId,
      p_vat_mode: value.vatMode,
      p_vat_rate: value.vatRate,
    });
    throwIfRpcError(error);
    return null;
  });
}

const activateSchema = z.object({
  id,
  version,
  siteEngineerId: z.uuid({ message: "Choose the site engineer." }),
});

export async function activateProjectAction(input: z.input<typeof activateSchema>) {
  return runAction(["ceo"], async () => {
    const value = activateSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("activate_project", {
      p_id: value.id,
      p_version: value.version,
      p_site_engineer_id: value.siteEngineerId,
    });
    throwIfRpcError(error);
    return null;
  });
}

const statusSchema = z.object({
  id,
  version,
  status: z.enum(["active", "on_hold", "completed", "archived"]),
});

export async function setProjectStatusAction(input: z.input<typeof statusSchema>) {
  return runAction(["ceo"], async () => {
    const value = statusSchema.safeParse(input);
    if (!value.success) throw new UserError("Choose a valid project status.");
    const supabase = await createClient();
    const { error } = await supabase.rpc("set_project_status", {
      p_id: value.data.id,
      p_version: value.data.version,
      p_status: value.data.status,
    });
    throwIfRpcError(error);
    return null;
  });
}
