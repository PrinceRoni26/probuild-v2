import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { MaterialFormulaRow } from "@/types/app";

/** The signed-in user's own material formulas (D-133); RLS returns only their rows. */
export async function getMyFormulas(): Promise<MaterialFormulaRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("material_formulas").select("*");
  if (error) throw new Error(`Failed to load your formulas. ${error.message}`);
  return data ?? [];
}
