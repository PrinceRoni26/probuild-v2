import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { CatalogItemRow } from "@/types/app";

export async function getCatalog({ activeOnly = false } = {}): Promise<CatalogItemRow[]> {
  const supabase = await createClient();
  let query = supabase.from("cost_catalog_items").select("*").order("work_type").order("name");
  if (activeOnly) query = query.eq("is_active", true);
  const { data, error } = await query;
  if (error) throw new Error(`Failed to load the cost catalog. ${error.message}`);
  return data ?? [];
}
