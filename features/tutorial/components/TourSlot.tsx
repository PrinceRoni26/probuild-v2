"use client";

import { lessonById } from "@/features/tutorial/utils/tourSteps";
import { useTour } from "@/features/tutorial/hooks/useTour";
import { TourCard } from "@/features/tutorial/components/TourCard";

/**
 * Tour steps inside a dialog (D-139). An open dialog blocks clicks outside it, so the step's card
 * is drawn here, inside the dialog, instead of by the page overlay.
 */
export function TourSlot({ id, className }: { id: string; className?: string }) {
  const state = useTour();
  const step = state ? lessonById(state.lesson).steps[state.step] : null;
  const showing = Boolean(state && step?.slot && step.target === id);
  return (
    <div data-tour-slot={id} className={showing ? className : "hidden"}>
      {showing && state ? <TourCard state={state} className="w-full max-w-none shadow-none" /> : null}
    </div>
  );
}
