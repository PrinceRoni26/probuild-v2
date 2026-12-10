"use server";

import { SITE_ENGINEER_ROLES } from "@/lib/auth/routeAccess";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { runAction, throwIfRpcError } from "@/lib/actionResult";
import { id, isoDate, optionalText, requiredText, version } from "@/lib/validation";

const progressFields = z.object({
  progressDate: isoDate("Progress date"),
  overallPercent: z.coerce
    .number({ message: "Enter the progress percentage." })
    .min(0, "Progress must be between 0 and 100%.")
    .max(100, "Progress must be between 0 and 100%."),
  summary: requiredText("Work completed", 1000),
  remarks: optionalText("Remarks", 600),
});

const createSchema = progressFields.extend({ projectId: id });
const updateSchema = progressFields.extend({ id, version });

export type ProgressInput = z.input<typeof progressFields>;

export async function createProgressUpdateAction(input: z.input<typeof createSchema>) {
  return runAction([...SITE_ENGINEER_ROLES], async () => {
    const value = createSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("create_progress_update", {
      p_project_id: value.projectId,
      p_progress_date: value.progressDate,
      p_overall_percent: value.overallPercent,
      p_summary: value.summary,
      p_remarks: value.remarks ?? "",
    });
    throwIfRpcError(error);
    return null;
  });
}

export async function updateProgressUpdateAction(input: z.input<typeof updateSchema>) {
  return runAction([...SITE_ENGINEER_ROLES], async () => {
    const value = updateSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("update_progress_update", {
      p_id: value.id,
      p_version: value.version,
      p_progress_date: value.progressDate,
      p_overall_percent: value.overallPercent,
      p_summary: value.summary,
      p_remarks: value.remarks ?? "",
    });
    throwIfRpcError(error);
    return null;
  });
}

const voidSchema = z.object({ id, version, reason: requiredText("Reason", 500) });

export async function voidProgressUpdateAction(input: z.input<typeof voidSchema>) {
  return runAction([...SITE_ENGINEER_ROLES], async () => {
    const value = voidSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("void_progress_update", {
      p_id: value.id,
      p_version: value.version,
      p_reason: value.reason,
    });
    throwIfRpcError(error);
    return null;
  });
}
