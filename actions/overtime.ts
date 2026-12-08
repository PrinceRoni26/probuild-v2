"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { runAction, throwIfRpcError } from "@/lib/actionResult";
import { isoDate, requiredText, id, version } from "@/lib/validation";
import { OVERTIME_FILERS } from "@/features/overtime/utils/overtime";

const time = (label: string) => z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, `${label} must be a time like 17:00.`);

const saveSchema = z.object({
  id: id.nullable(),
  version: version.nullable(),
  projectId: z.string().uuid().nullable(),
  workDate: isoDate("Date"),
  start: time("Start time"),
  end: time("End time"),
  reason: requiredText("Reason", 1000),
}).refine((value) => value.start !== value.end, { message: "The end time must be different from the start time.", path: ["end"] });

/** File overtime, or fix and resend a returned one (D-092). Hours are worked out in the RPC. */
export async function saveOvertimeAction(input: z.input<typeof saveSchema>) {
  return runAction([...OVERTIME_FILERS], async () => {
    const value = saveSchema.parse(input);
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("save_overtime_request", {
      p_id: value.id, p_version: value.version, p_project_id: value.projectId, p_work_date: value.workDate,
      p_start: value.start, p_end: value.end, p_reason: value.reason,
    });
    throwIfRpcError(error);
    return { id: data as string };
  });
}

const cancelSchema = z.object({ id, version });

export async function cancelOvertimeAction(input: z.input<typeof cancelSchema>) {
  return runAction([...OVERTIME_FILERS], async () => {
    const value = cancelSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("cancel_overtime_request", { p_id: value.id, p_version: value.version });
    throwIfRpcError(error);
    return null;
  });
}

const reviewSchema = z.object({ id, version, decision: z.enum(["approve", "return"]), reason: z.string().trim().max(1000).optional() })
  .refine((value) => value.decision === "approve" || Boolean(value.reason), { message: "Add a reason for returning the request.", path: ["reason"] });

/** Only the CEO approves or returns overtime (D-092). */
export async function reviewOvertimeAction(input: z.input<typeof reviewSchema>) {
  return runAction(["ceo"], async () => {
    const value = reviewSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("review_overtime_request", {
      p_id: value.id, p_version: value.version, p_decision: value.decision, p_reason: value.reason ?? "",
    });
    throwIfRpcError(error);
    return null;
  });
}
