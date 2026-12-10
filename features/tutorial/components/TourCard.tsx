"use client";

import { FileSpreadsheet, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { lessonById } from "@/features/tutorial/utils/tourSteps";
import { tour, type TourState } from "@/features/tutorial/hooks/useTour";

const WAITING: Record<string, string> = {
  click: "Moves on when you click it.",
  "project-page": "Moves on when the project opens.",
};

/** One tour step: what to do, where it is in the Excel, and Back / Next / Exit (D-139). */
export function TourCard({ state, className, children }: { state: TourState; className?: string; children?: React.ReactNode }) {
  const lesson = lessonById(state.lesson);
  const step = lesson.steps[state.step];
  if (!step) return null;
  const last = state.step === lesson.steps.length - 1;
  const waits = step.advance === "next" ? null
    : typeof step.advance === "string" ? WAITING[step.advance] : "Moves on by itself when you finish this.";

  return (
    <div role="group" aria-live="polite" aria-label={`Tutorial: ${step.title}`}
      className={cn("grid w-80 max-w-[calc(100vw-2rem)] gap-2 rounded-xl border border-primary/40 bg-card p-4 text-sm text-card-foreground shadow-lg", className)}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-muted-foreground">{lesson.title} · step {state.step + 1} of {lesson.steps.length}</p>
          <p className="font-semibold text-foreground">{step.title}</p>
        </div>
        <button type="button" onClick={tour.exit} aria-label="Exit the tutorial"
          className="-m-1 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <p className="leading-relaxed">{step.body}</p>
      <p className="flex gap-2 rounded-lg bg-brand-soft px-3 py-2 text-xs leading-relaxed">
        <FileSpreadsheet className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <span><strong>In the Excel:</strong> {step.excel}</span>
      </p>
      {children}
      <div className="flex items-center justify-between gap-2 pt-1">
        <Button type="button" variant="ghost" size="sm" onClick={tour.back} disabled={state.step === 0}>Back</Button>
        {waits ? (
          <span className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{waits}</span>
            <Button type="button" variant="outline" size="sm" onClick={tour.next}>Skip</Button>
          </span>
        ) : (
          <Button type="button" size="sm" onClick={tour.next}>{last ? "Finish lesson" : "Next"}</Button>
        )}
      </div>
    </div>
  );
}
