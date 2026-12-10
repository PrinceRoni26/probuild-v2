"use client";

import { practiceReturnEstimateAction } from "@/actions/tutorial";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/app/PageHeader";
import { useRunAction } from "@/components/app/useRunAction";

/**
 * On a submitted practice estimate (D-139): nothing reached the CEO, so the estimator can pretend
 * the CEO returned it and practise fixing and resubmitting.
 */
export function PracticeReturnButton({ estimateId, version }: { estimateId: string; version: number }) {
  const { run, isRunning } = useRunAction();
  return (
    <Notice>
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span>Practice: this was not sent to the CEO. In a real project you would wait for the CEO&apos;s decision here.</span>
        <Button data-tour="practice-return" size="sm" variant="outline" loading={isRunning("return")}
          onClick={() => run(() => practiceReturnEstimateAction({ id: estimateId, version }), {
            key: "return", success: "Practice: the CEO returned your estimate. See the reason above the estimate.",
          })}>
          Pretend the CEO returned it
        </Button>
      </span>
    </Notice>
  );
}
