"use server";

import { z } from "zod";
import { ESTIMATOR_ROLES } from "@/lib/auth/routeAccess";
import { createClient } from "@/lib/supabase/server";
import { runAction, throwIfRpcError } from "@/lib/actionResult";
import { id, version } from "@/lib/validation";

// Practice projects for the estimator tutorial (D-139).

/** "Pretend the CEO returned it": returns the estimator's own submitted practice estimate. */
export async function practiceReturnEstimateAction(input: { id: string; version: number }) {
  return runAction([...ESTIMATOR_ROLES], async () => {
    const value = z.object({ id, version }).parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("practice_return_estimate", { p_id: value.id, p_version: value.version });
    throwIfRpcError(error);
    return null;
  });
}

/** "Start over": archives the estimator's practice projects so lesson 1 makes a new one. */
export async function restartPracticeAction() {
  return runAction([...ESTIMATOR_ROLES], async () => {
    const supabase = await createClient();
    const { error } = await supabase.rpc("restart_practice");
    throwIfRpcError(error);
    return null;
  });
}
