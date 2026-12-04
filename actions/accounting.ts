"use server";

import { randomUUID } from "crypto";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createDownloadUrl, createViewUrl, removePrivateFile, safeFileName, uploadPrivateFile } from "@/lib/supabase/storage";
import { runAction, throwIfRpcError, UserError } from "@/lib/actionResult";
import { decision, id, isoDate, optionalText, pesoAmount, requiredText, sqlNull, version } from "@/lib/validation";

/** Accounting expenses and company overhead (D-045, D-046). Every write: action → one RPC. */

const PROOF_TYPES = new Set(["application/pdf", "image/png", "image/jpeg"]);
const MAX_PROOF_BYTES = 10 * 1024 * 1024;

const CATEGORIES = [
  "labor", "subcontractor", "equipment", "permits_misc",
  "office_rent", "admin_salaries", "utilities", "office_supplies", "other_overhead",
] as const;

const allocationSchema = z.object({
  estimateItemId: z.uuid().nullable().optional(),
  boqItemId: z.uuid().nullable().optional(),
  amount: pesoAmount("Line amount").optional(),
});

const expenseSchema = z.object({
  id: id.optional(),
  version: z.coerce.number().int().positive().optional(),
  projectId: id.nullable(),
  category: z.enum(CATEGORIES, { message: "Choose a category." }),
  periodStart: isoDate("Period start").optional(),
  periodEnd: isoDate("Period end").optional(),
  workerCount: z.coerce.number({ message: "Enter the number of workers." }).int("Enter a whole number of workers.")
    .min(1, "Enter at least 1 worker.").max(999, "Enter at most 999 workers.").optional(),
  amount: pesoAmount("Amount"),
  expenseDate: isoDate("Date paid"),
  payee: optionalText("Paid to", 200),
  referenceNo: optionalText("Reference no.", 100),
  description: optionalText("Description", 300),
  notes: optionalText("Notes", 1000),
  allocations: z.array(allocationSchema).max(50),
}).refine((value) => value.category !== "labor" || value.workerCount !== undefined, {
  message: "Enter the number of workers paid in this period.", path: ["workerCount"],
});

const text = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
};

/** Creates or revises an expense (multipart form). It goes to the CEO for approval either way. */
export async function saveExpenseAction(formData: FormData) {
  return runAction(["accounting"], async () => {
    let allocations: unknown = [];
    try {
      allocations = JSON.parse(text(formData, "allocations") ?? "[]");
    } catch {
      throw new UserError("Choose the estimate line again.");
    }
    const value = expenseSchema.parse({
      id: text(formData, "id"),
      version: text(formData, "version"),
      projectId: text(formData, "projectId") ?? null,
      category: text(formData, "category"),
      periodStart: text(formData, "periodStart"),
      periodEnd: text(formData, "periodEnd"),
      workerCount: text(formData, "workerCount"),
      amount: text(formData, "amount") ?? "",
      expenseDate: text(formData, "expenseDate") ?? "",
      payee: text(formData, "payee"),
      referenceNo: text(formData, "referenceNo"),
      description: text(formData, "description"),
      notes: text(formData, "notes"),
      allocations,
    });
    const isNew = value.version === undefined;
    const expenseId = isNew ? randomUUID() : value.id;
    if (!expenseId) throw new UserError("A record reference is missing.");

    const file = formData.get("file");
    const hasFile = file instanceof File && file.size > 0;
    if (isNew && !hasFile) throw new UserError("Attach the proof (receipt, invoice or payroll summary).");
    if (hasFile && file.size > MAX_PROOF_BYTES) throw new UserError("Files must be 10 MB or smaller.");
    if (hasFile && !PROOF_TYPES.has(file.type)) throw new UserError("Upload the proof as PDF, PNG, or JPEG.");

    const path = hasFile ? `${value.projectId ?? "overhead"}/${expenseId}/${randomUUID()}-${safeFileName(file.name)}` : null;
    if (path && hasFile) await uploadPrivateFile("expense-proofs", path, file);

    const supabase = await createClient();
    const { error } = await supabase.rpc("save_expense", {
      p_id: expenseId,
      p_version: sqlNull(value.version ?? null),
      p_project_id: sqlNull(value.projectId),
      p_category: value.category,
      p_period_start: sqlNull(value.periodStart ?? null),
      p_period_end: sqlNull(value.periodEnd ?? null),
      p_amount: value.amount,
      p_expense_date: value.expenseDate,
      p_payee: value.payee ?? "",
      p_reference_no: value.referenceNo ?? "",
      p_description: value.description ?? "",
      p_notes: value.notes ?? "",
      p_allocations: value.allocations.map((entry) => ({
        estimate_item_id: entry.estimateItemId ?? null,
        boq_item_id: entry.boqItemId ?? null,
        amount: entry.amount ?? null,
      })),
      p_proof_path: sqlNull(path),
      p_proof_file_name: sqlNull(hasFile ? file.name.slice(0, 255) : null),
      p_proof_mime_type: sqlNull(hasFile ? file.type : null),
      p_worker_count: sqlNull(value.category === "labor" ? value.workerCount ?? null : null),
    });
    if (error && path) await removePrivateFile("expense-proofs", path);
    throwIfRpcError(error);
    return null;
  });
}

const reviewSchema = z.object({ id, version, decision, reason: optionalText("Reason", 1000) });

/** CEO approves an expense, or returns it to Accounting with a reason. */
export async function reviewExpenseAction(input: z.input<typeof reviewSchema>) {
  return runAction(["ceo"], async () => {
    const value = reviewSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("review_expense", {
      p_id: value.id, p_version: value.version, p_decision: value.decision, p_reason: value.reason ?? "",
    });
    throwIfRpcError(error);
    return null;
  });
}

const voidSchema = z.object({ id, version, reason: requiredText("Reason", 1000) });

/** CEO voids an approved expense; Accounting cancels one not yet approved. Never deleted. */
export async function voidExpenseAction(input: z.input<typeof voidSchema>) {
  return runAction(["ceo", "accounting"], async () => {
    const value = voidSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("void_expense", { p_id: value.id, p_version: value.version, p_reason: value.reason });
    throwIfRpcError(error);
    return null;
  });
}

/** Signed link to an expense's proof. The RLS read decides access (CEO and Accounting only). */
export async function getExpenseProofUrlAction(input: { id: string; view?: boolean }) {
  return runAction(["ceo", "accounting"], async () => {
    const supabase = await createClient();
    const { data } = await supabase.from("expenses").select("proof_path, proof_file_name").eq("id", id.parse(input.id)).maybeSingle();
    if (!data) throw new UserError("Proof not found.");
    return input.view
      ? createViewUrl("expense-proofs", data.proof_path)
      : createDownloadUrl("expense-proofs", data.proof_path, data.proof_file_name);
  });
}
