"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { runAction, throwIfRpcError, UserError } from "@/lib/actionResult";
import { removePrivateFiles, type StorageBucket } from "@/lib/supabase/storage";
import { id, isoDate, optionalText, requiredText, version } from "@/lib/validation";
import { ESTIMATOR_ROLES } from "@/lib/auth/routeAccess";

const optionalDate = (label: string) =>
  z.string().trim().transform((value) => value || null).pipe(isoDate(label).nullable());

// D-128: the estimator creates the project; dates are optional; no budget ceiling (D-129) or VAT (D-130).
const projectFields = z
  .object({
    name: requiredText("Project name", 200),
    location: requiredText("Location", 300),
    clientName: optionalText("Client", 200),
    description: optionalText("Description", 2000),
    startDate: optionalDate("Start date"),
    endDate: optionalDate("End date"),
  })
  .refine((value) => !value.startDate || !value.endDate || value.endDate >= value.startDate, {
    message: "End date cannot be before the start date.",
    path: ["endDate"],
  });

export type ProjectFormInput = z.input<typeof projectFields> & { estimateEngineerId?: string; practice?: boolean };

export async function createProjectAction(input: ProjectFormInput) {
  return runAction([...ESTIMATOR_ROLES], async () => {
    const value = projectFields.parse(input);
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("create_project", {
      p_name: value.name,
      p_location: value.location,
      p_client_name: value.clientName ?? "",
      p_description: value.description ?? "",
      p_start_date: value.startDate,
      p_end_date: value.endDate,
      // A practice project from the tutorial (D-139): only its estimator sees it. Sent only when
      // true, so creating a real project works even before that migration is applied.
      ...(input.practice === true ? { p_is_practice: true } : {}),
    });
    throwIfRpcError(error);
    return { projectId: data as string };
  });
}

/** The CEO or the project's estimator edits the details and dates; only the CEO changes the estimator. */
export async function updateProjectAction(input: ProjectFormInput & { id: string; version: number }) {
  return runAction(["ceo", ...ESTIMATOR_ROLES], async (session) => {
    const value = projectFields.parse(input);
    const target = z.object({ id, version }).parse(input);
    const engineerId = session.profile.role === "ceo" && input.estimateEngineerId
      ? z.uuid({ message: "Choose the estimator." }).parse(input.estimateEngineerId)
      : null;
    const supabase = await createClient();
    const { error } = await supabase.rpc("update_project", {
      p_id: target.id,
      p_version: target.version,
      p_name: value.name,
      p_location: value.location,
      p_client_name: value.clientName ?? "",
      p_description: value.description ?? "",
      p_start_date: value.startDate,
      p_end_date: value.endDate,
      p_estimate_engineer_id: engineerId,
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

// Erasing a project (D-140): the estimator who created it, any time, with everything in it.

export type EraseSummary = {
  name: string; status: string; estimates: number; lines: number; requests: number; orders: number;
  deliveries: number; payments: number; paid: number; expenses: number; expense_total: number;
  progress: number; documents: number;
};

/** What erasing would remove, for the confirm dialog. */
export async function getEraseSummaryAction(projectId: string) {
  return runAction([...ESTIMATOR_ROLES], async () => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("project_erase_summary", { p_id: id.parse(projectId) });
    throwIfRpcError(error);
    return data as EraseSummary;
  }, { revalidate: false });
}

const BUCKETS: StorageBucket[] = ["project-documents", "estimate-files", "site-request-photos", "purchase-receipts", "expense-proofs"];

/** Erases the project and every record in it, then its stored files. Cannot be undone. */
export async function eraseProjectAction(input: { id: string; confirmName: string }) {
  return runAction([...ESTIMATOR_ROLES], async () => {
    const value = z.object({ id, confirmName: z.string().trim().min(1, "Type the project name.").max(200) }).parse(input);
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("erase_project", { p_id: value.id, p_confirm_name: value.confirmName });
    throwIfRpcError(error);
    // The records are gone; now the files (the RPC confirmed the caller and listed them).
    const files = (data ?? {}) as Record<string, string[]>;
    for (const bucket of BUCKETS) {
      const paths = (files[bucket] ?? []).filter(Boolean);
      if (paths.length) await removePrivateFiles(bucket, paths);
    }
    return null;
  });
}
