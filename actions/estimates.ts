"use server";

import { ESTIMATOR_ROLES } from "@/lib/auth/routeAccess";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { runAction, throwIfRpcError } from "@/lib/actionResult";
import {
  decision, id, optionalText, pesoAmount, quantity, requiredText, sqlNull, version,
} from "@/lib/validation";

const COST_CATEGORIES = [
  "materials", "labor", "equipment", "permits", "services", "utilities", "transportation", "miscellaneous", "subcontract",
] as const;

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
  // VAT is chosen per estimate (D-130).
  vatMode: z.enum(["none", "exclusive", "inclusive"], { message: "Choose how VAT applies." }),
  vatRate: z.coerce.number({ message: "Enter the VAT rate." }).min(0, "VAT rate cannot be negative.").max(100, "VAT rate cannot exceed 100%."),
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

/** The estimator saves their draft; the CEO saves edits to a submitted estimate (D-131). The RPC decides which. */
export async function saveEstimateAction(input: SaveEstimateInput) {
  return runAction(["ceo", ...ESTIMATOR_ROLES], async () => {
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
        vat_mode: value.quote.vatMode, vat_rate: value.quote.vatMode === "none" ? 0 : value.quote.vatRate,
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

// Estimate files (Excel workbook, subcontractor quotes) were removed entirely (D-056, D-113).
