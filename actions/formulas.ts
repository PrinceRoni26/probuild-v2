"use server";

import { z } from "zod";
import { ESTIMATOR_ROLES } from "@/lib/auth/routeAccess";
import { createClient } from "@/lib/supabase/server";
import { runAction, throwIfRpcError, UserError } from "@/lib/actionResult";
import { checkFormula } from "@/lib/formula";
import { id, sqlNull, version } from "@/lib/validation";
import type { MaterialFormulaRow } from "@/types/app";

// Material formulas (D-133): each estimator (or the CEO) keeps their own, per catalog item.
const saveSchema = z.object({
  id: id.nullable(),
  version: version.nullable(),
  catalogItemId: id,
  inputs: z.array(z.string().trim()).min(1, "Add at least one input, e.g. area.").max(12, "A formula can have at most 12 inputs."),
  expression: z.string().trim().min(1, "Write the formula.").max(500, "The formula is too long (500 characters at most)."),
});

export async function saveMaterialFormulaAction(input: z.input<typeof saveSchema>) {
  return runAction(["ceo", ...ESTIMATOR_ROLES], async () => {
    const value = saveSchema.parse(input);
    const problem = checkFormula(value.expression, value.inputs);
    if (problem) throw new UserError(problem);
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("save_material_formula", {
      p_id: sqlNull(value.id),
      p_version: sqlNull(value.version),
      p_catalog_item_id: value.catalogItemId,
      p_inputs: value.inputs,
      p_expression: value.expression,
    });
    throwIfRpcError(error);
    const { data: saved } = await supabase.from("material_formulas").select("*").eq("id", data as string).single();
    if (!saved) throw new UserError("The formula was saved, but could not be read back. Reload the page.");
    return saved as MaterialFormulaRow;
  }, { revalidate: false });
}

export async function deleteMaterialFormulaAction(input: { id: string; version: number }) {
  return runAction(["ceo", ...ESTIMATOR_ROLES], async () => {
    const value = z.object({ id, version }).parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("delete_material_formula", { p_id: value.id, p_version: value.version });
    throwIfRpcError(error);
    return null;
  }, { revalidate: false });
}
