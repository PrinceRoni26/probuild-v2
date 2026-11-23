"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/actionTypes";

/**
 * Runs a server action, shows a toast, and refreshes the page on success.
 * Resolves to true when the action succeeded (callers close dialogs on true and
 * keep the user's input on false, e.g. after a version conflict).
 */
export function useRunAction() {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function run<T>(
    action: () => Promise<ActionResult<T>>,
    options: { success?: string; onSuccess?: (data: T) => void } = {},
  ): Promise<boolean> {
    return new Promise((resolve) => {
      startTransition(async () => {
        const result = await action();
        if (!result.ok) {
          toast.error(result.error);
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

  return { pending, run };
}
