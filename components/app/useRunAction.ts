"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/actionTypes";
import { markServerFieldErrors } from "@/lib/fieldErrors";

/**
 * Runs a server action, shows a toast, and refreshes the page on success. On failure,
 * fields named in `fieldErrors` are marked red (D-050).
 * Resolves to true when the action succeeded (callers close dialogs on true and
 * keep the user's input on false, e.g. after a version conflict).
 *
 * `pending` is true while any action runs (use it to disable other buttons). Give each
 * button its own `key` and show its spinner with `isRunning(key)`, so only the button
 * that was pressed spins (D-050).
 */
export function useRunAction() {
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const [runningKey, setRunningKey] = useState<string | null>(null);

  function run<T>(
    action: () => Promise<ActionResult<T>>,
    options: { success?: string; onSuccess?: (data: T) => void; key?: string } = {},
  ): Promise<boolean> {
    setRunningKey(options.key ?? "default");
    return new Promise((resolve) => {
      startTransition(async () => {
        const result = await action();
        if (!result.ok) {
          toast.error(result.error);
          if (result.fieldErrors) markServerFieldErrors(result.fieldErrors);
          resolve(false);
          return;
        }
        if (options.success) toast.success(options.success);
        options.onSuccess?.(result.data);
        router.refresh();
        resolve(true);
      });
    });
  }

  /** True while the action started with this `key` is running. */
  const isRunning = (key = "default") => pending && runningKey === key;

  return { pending, run, isRunning };
}
