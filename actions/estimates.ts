"use server";

import { ENGINEER_ROLES, ESTIMATOR_ROLES } from "@/lib/auth/routeAccess";
import { randomUUID } from "crypto";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createDownloadUrl, removePrivateFile, safeFileName, uploadPrivateFile } from "@/lib/supabase/storage";
import { runAction, throwIfRpcError, UserError } from "@/lib/actionResult";
import {
  decision, id, optionalText, pesoAmount, quantity, requiredText, sqlNull, version,
} from "@/lib/validation";
import { buildPreview, detectTotal, loadWorkbook } from "@/features/estimates/server/workbook";

const COST_CATEGORIES = [
  "materials", "labor", "equipment", "permits", "services", "utilities", "transportation", "miscellaneous", "subcontract",
] as const;

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const QUOTE_TYPES = new Set(["application/pdf", "image/png", "image/jpeg", XLSX_TYPE]);
const MAX_FILE_BYTES = 10 * 1024 * 1024;

const lineSchema = z
  .object({
    description: requiredText("Line description", 300),
    category: z.enum(COST_CATEGORIES, { message: "Choose a cost type." }),
    unit: requiredText("Line unit", 40),
    quantity: quantity("Line quantity"),
    unitCost: pesoAmount("Unit cost", { allowZero: true }),
    catalogItemId: z.uuid().nullable().optional(),
    subcontractorName: optionalText("Subcontractor", 200),
    quoteRef: optionalText("Quote reference", 100),
    notes: optionalText("Line notes", 500),
    location: optionalText("Location", 120),
  })
  .refine((line) => line.category !== "subcontract" || (line.subcontractorName && line.quoteRef), {
    message: "Subcontract lines need the subcontractor and quote reference.",
  });

const boqSchema = z.object({
  itemNo: requiredText("BOQ item number", 20),
  scope: requiredText("Scope of work", 300),
  quantity: quantity("BOQ quantity"),
  unit: requiredText("BOQ unit", 40),
  notes: optionalText("BOQ notes", 500),
  lines: z.array(lineSchema).max(300, "A BOQ item can have at most 300 lines."),
});

const quoteSchema = z.object({
  indirect1Label: optionalText("Indirect cost name", 60),
  indirect1Pct: z.coerce.number({ message: "Enter the indirect cost %." }).min(0).max(100, "Indirect cost must be 100% or less."),
  indirect2Label: optionalText("Indirect cost name", 60),
  indirect2Pct: z.coerce.number({ message: "Enter the indirect cost %." }).min(0).max(100, "Indirect cost must be 100% or less."),
  indirect3Label: optionalText("Indirect cost name", 60),
  indirect3Pct: z.coerce.number({ message: "Enter the indirect cost %." }).min(0).max(100, "Indirect cost must be 100% or less."),
  indirect3Applied: z.boolean(),
  discount: z.union([z.literal(""), pesoAmount("Discount", { allowZero: true })]).optional(),
  exclusions: optionalText("Exclusions", 4000),
  terms: optionalText("Terms and conditions", 4000),
});

const saveSchema = z.object({
  projectId: id,
  quote: quoteSchema,
  estimateId: id.nullable(),
  version: version.nullable(),
  notes: optionalText("Notes", 2000),
  boq: z.array(boqSchema).max(200, "An estimate can have at most 200 BOQ items."),
});

export type SaveEstimateInput = z.input<typeof saveSchema>;

export async function saveEstimateAction(input: SaveEstimateInput) {
  return runAction([...ESTIMATOR_ROLES], async () => {
    const value = saveSchema.parse(input);
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("save_estimate", {
      p_project_id: value.projectId,
      p_estimate_id: sqlNull(value.estimateId),
      p_version: sqlNull(value.version),
      p_notes: value.notes ?? "",
      p_quote: {
        indirect1_label: value.quote.indirect1Label, indirect1_pct: value.quote.indirect1Pct,
        indirect2_label: value.quote.indirect2Label, indirect2_pct: value.quote.indirect2Pct,
        indirect3_label: value.quote.indirect3Label, indirect3_pct: value.quote.indirect3Pct, indirect3_applied: value.quote.indirect3Applied,
        discount: value.quote.discount || 0, exclusions: value.quote.exclusions, terms: value.quote.terms,
      },
      p_boq: value.boq.map((item) => ({
        item_no: item.itemNo,
        scope: item.scope,
        quantity: item.quantity,
        unit: item.unit,
        notes: item.notes,
        lines: item.lines.map((line) => ({
          description: line.description,
          category: line.category,
          unit: line.unit,
          quantity: line.quantity,
          unit_cost: line.unitCost,
          catalog_item_id: line.catalogItemId ?? null,
          subcontractor_name: line.subcontractorName,
          quote_ref: line.quoteRef,
          notes: line.notes,
          location: line.location,
        })),
      })),
    });
    throwIfRpcError(error);
    // The editor autosaves (D-058) and keeps going with the new version, without reloading.
    const { data: saved } = await supabase.from("estimates").select("version").eq("id", data as string).single();
    return { estimateId: data as string, version: saved?.version ?? null };
  });
}

const targetSchema = z.object({ id, version });

export async function submitEstimateAction(input: z.input<typeof targetSchema>) {
  return runAction([...ESTIMATOR_ROLES], async () => {
    const value = targetSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("submit_estimate", { p_id: value.id, p_version: value.version });
    throwIfRpcError(error);
    return null;
  });
}

/** Estimate engineer: pull a submitted estimate back to draft before the CEO reviews it. */
export async function withdrawEstimateAction(input: z.input<typeof targetSchema>) {
  return runAction([...ESTIMATOR_ROLES], async () => {
    const value = targetSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("withdraw_estimate", { p_id: value.id, p_version: value.version });
    throwIfRpcError(error);
    return null;
  });
}

export async function discardEstimateAction(input: z.input<typeof targetSchema>) {
  return runAction([...ESTIMATOR_ROLES], async () => {
    const value = targetSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("discard_estimate", { p_id: value.id, p_version: value.version });
    throwIfRpcError(error);
    return null;
  });
}

const reviewSchema = z.object({ id, version, decision, reason: optionalText("Reason", 1000) });

export async function reviewEstimateAction(input: z.input<typeof reviewSchema>) {
  return runAction(["ceo"], async () => {
    const value = reviewSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("review_estimate", {
      p_id: value.id, p_version: value.version, p_decision: value.decision, p_reason: value.reason ?? "",
    });
    throwIfRpcError(error);
    // The project's new version, so the CEO can activate it right after approving (D-052).
    const { data: project } = await supabase.from("projects").select("id, version").eq("approved_estimate_id", value.id).maybeSingle();
    return { projectId: project?.id ?? null, projectVersion: project?.version ?? null };
  });
}

// Files ---------------------------------------------------------------------------------

/** Attaches a subcontractor quote. The Excel estimate upload was removed (D-056). */
export async function uploadEstimateFileAction(formData: FormData) {
  return runAction([...ESTIMATOR_ROLES], async () => {
    const value = z
      .object({ estimateId: id, kind: z.enum(["subcontract_quote"]) })
      .parse({ estimateId: formData.get("estimateId"), kind: formData.get("kind") });
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) throw new UserError("Choose a file to upload.");
    if (file.size > MAX_FILE_BYTES) throw new UserError("Files must be 10 MB or smaller.");
    const isXlsx = file.type === XLSX_TYPE || file.name.toLowerCase().endsWith(".xlsx");
    if (!QUOTE_TYPES.has(file.type) && !isXlsx) {
      throw new UserError("Upload the quote as PDF, PNG, JPEG, or Excel .xlsx.");
    }

    let detected: { amount: number; label: string } | null = null;
    if (isXlsx) {
      try {
        detected = detectTotal(await loadWorkbook(Buffer.from(await file.arrayBuffer())));
      } catch {
        throw new UserError("This file could not be opened as an Excel workbook.");
      }
    }

    const supabase = await createClient();
    const { data: estimate } = await supabase.from("estimates").select("id, project_id").eq("id", value.estimateId).maybeSingle();
    if (!estimate) throw new UserError("Estimate not found. Save the draft first.");

    const path = `${estimate.project_id}/${estimate.id}/${randomUUID()}-${safeFileName(file.name)}`;
    const mime = isXlsx ? XLSX_TYPE : file.type;
    await uploadPrivateFile("estimate-files", path, new File([await file.arrayBuffer()], file.name, { type: mime }));
    const { error } = await supabase.rpc("record_estimate_file", {
      p_estimate_id: estimate.id,
      p_kind: value.kind,
      p_file_name: file.name.slice(0, 255),
      p_storage_path: path,
      p_mime_type: mime,
      p_file_size: file.size,
      p_detected_total: sqlNull(detected?.amount),
      p_total_label: detected?.label ?? "",
    });
    if (error) await removePrivateFile("estimate-files", path);
    throwIfRpcError(error);
    return { detectedTotal: detected?.amount ?? null };
  });
}

export async function removeEstimateFileAction(fileId: string) {
  return runAction([...ESTIMATOR_ROLES], async () => {
    const supabase = await createClient();
    const { error } = await supabase.rpc("remove_estimate_file", { p_id: id.parse(fileId) });
    throwIfRpcError(error);
    return null;
  });
}

async function readableFile(fileId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("estimate_files")
    .select("storage_path, file_name, mime_type, removed_at")
    .eq("id", id.parse(fileId))
    .maybeSingle();
  if (!data || data.removed_at) throw new UserError("File not found.");
  return data;
}

export async function getEstimateFileUrlAction(fileId: string) {
  return runAction(["ceo", ...ENGINEER_ROLES], async () => {
    const file = await readableFile(fileId);
    return createDownloadUrl("estimate-files", file.storage_path, file.file_name);
  });
}

/** Sheet preview for viewing the workbook in the browser. */
export async function previewEstimateWorkbookAction(fileId: string) {
  return runAction(["ceo", ...ENGINEER_ROLES], async () => {
    const file = await readableFile(fileId);
    if (file.mime_type !== XLSX_TYPE) throw new UserError("Only Excel files can be previewed.");
    const url = await createDownloadUrl("estimate-files", file.storage_path, file.file_name);
    const response = await fetch(url);
    if (!response.ok) throw new UserError("Unable to open the file.");
    return { fileName: file.file_name, sheets: buildPreview(await loadWorkbook(Buffer.from(await response.arrayBuffer()))) };
  });
}
