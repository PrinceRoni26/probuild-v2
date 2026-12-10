import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { MaterialNoteRow } from "@/types/app";

/** The signed-in user's own material notepads (D-141); RLS returns only their rows. */
export async function getMyNotes(): Promise<MaterialNoteRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("material_notes").select("*");
  if (error) throw new Error(`Failed to load your notes. ${error.message}`);
  return data ?? [];
}
