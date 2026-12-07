"use server";

import { ESTIMATOR_ROLES } from "@/lib/auth/routeAccess";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { runAction, throwIfRpcError } from "@/lib/actionResult";
import { pesoAmount, requiredText, sqlNull } from "@/lib/validation";

const catalogSchema = z.object({
  id: z.uuid().nullable(),
  version: z.number().int().positive().nullable(),
  name: requiredText("Item name", 200),
  category: z.enum(
    ["materials", "labor", "equipment", "permits", "services", "utilities", "transportation", "miscellaneous", "subcontract"],
    { message: "Choose a category." },
  ),
  unit: requiredText("Unit", 40),
  unitCost: pesoAmount("Unit cost", { allowZero: true }),
  isActive: z.boolean(),
  workType: requiredText("Work type", 60),
  ownerSupplied: z.boolean(),
});

export type CatalogItemInput = z.input<typeof catalogSchema>;

export async function saveCatalogItemAction(input: CatalogItemInput) {
  return runAction(["ceo", ...ESTIMATOR_ROLES], async () => {
    const value = catalogSchema.parse(input);
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("save_catalog_item", {
      p_id: sqlNull(value.id),
      p_version: sqlNull(value.version),
      p_name: value.name,
      p_category: value.category,
      p_unit: value.unit,
      p_unit_cost: value.unitCost,
      p_is_active: value.isActive,
      p_work_type: value.workType,
      p_owner_supplied: value.ownerSupplied,
    });
    throwIfRpcError(error);
    return { id: data as string };
  });
}
