"use server";

import { z } from "zod";
import { ESTIMATOR_ROLES } from "@/lib/auth/routeAccess";
import { createClient } from "@/lib/supabase/server";
import { runAction, throwIfRpcError } from "@/lib/actionResult";
import { id, version } from "@/lib/validation";

// Material notepad (D-141): each estimator (or the CEO) keeps their own notes per catalog material.
const saveSchema = z.object({
  catalogItemId: id,
  version: version.nullable(),
  body: z.string().max(20000, "The notepad is too long (20,000 characters at most)."),
});

export async function saveMaterialNoteAction(input: z.input<typeof saveSchema>) {
  return runAction(["ceo", ...ESTIMATOR_ROLES], async () => {
    const value = saveSchema.parse(input);
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("save_material_note", {
      p_catalog_item_id: value.catalogItemId, p_version: value.version, p_body: value.body,
    });
    throwIfRpcError(error);
    return { version: data as number };
  }, { revalidate: false });
}
