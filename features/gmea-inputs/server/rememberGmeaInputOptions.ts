import "server-only";
import { gmeaRpcClient } from "@/features/gmea-legacy/server/gmeaRpc";
import { normalizeGmeaSavedOptions } from "@/features/gmea-inputs/utils/gmeaInputOptions";
import type { GmeaSavedOptionField } from "@/features/gmea-inputs/types";

// Call only after authorization/input validation and before the financial write,
// so a suggestion-storage failure cannot make a completed payment look unsaved.
// The RPC ignores duplicates (the unique index ignores letter case).
export async function rememberGmeaInputOptions(input: Partial<Record<GmeaSavedOptionField, string>>) {
  const options = normalizeGmeaSavedOptions(input);
  if (!options.length) return;
  const db = await gmeaRpcClient();
  const { error } = await db.rpc("gmea_remember_input_options", { p_options: options });
  if (error) throw new Error("Unable to save the reusable input value. Please try again.");
}
