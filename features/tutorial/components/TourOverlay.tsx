"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { lessonById, type TourStep } from "@/features/tutorial/utils/tourSteps";
import { tour, useTour, type TourState } from "@/features/tutorial/hooks/useTour";
import { TourCard } from "@/features/tutorial/components/TourCard";

type Box = { top: number; left: number; width: number; height: number };

const PROJECT_PATH = /^\/projects\/([0-9a-f-]{36})$/i;
const CARD_WIDTH = 320;
const GAP = 12;

/** The visible element for a step's target, if it is on the page. */
function findTarget(step: TourStep): Element | null {
  if (step.slot) return document.querySelector(`[data-tour-slot="${step.target}"]`);
  const all = [...document.querySelectorAll(`[data-tour="${step.target}"]`)];
  return all.find((element) => element.getClientRects().length > 0) ?? null;
}

/** Where the step happens, for "Take me there". */
function hrefFor(step: TourStep, state: TourState) {
  if (step.where === "home" || !state.practiceId) return "/projects";
  return step.where === "estimate" ? `/projects/${state.practiceId}?tab=estimate` : `/projects/${state.practiceId}`;
}

/**
 * The guided tour over the real screens (D-139): dims the page around the step's button, with the
 * step's card next to it. Steps inside dialogs show in the dialog's <TourSlot> instead. Mounted in
 * the app frame for estimators; renders nothing unless a lesson is running.
 */
export function TourOverlay() {
  const state = useTour();
  const pathname = usePathname();
  const step = state ? lessonById(state.lesson).steps[state.step] : null;
  const [box, setBox] = useState<Box | null>(null);
  const [missing, setMissing] = useState(false);

  // Follow the target as the page scrolls, resizes or changes.
  useEffect(() => {
    if (!step) return;
    let scrolled = false;
    let misses = 0;
    const measure = () => {
      const element = findTarget(step);
      if (!element) {
        misses += 1;
        setBox(null);
        setMissing(misses > 3); // give the page a moment to load before saying "take me there"
        return;
      }
      misses = 0;
      setMissing(false);
      if (step.slot) { setBox(null); return; }
      if (!scrolled) { element.scrollIntoView({ block: "center", behavior: "smooth" }); scrolled = true; }
      const rect = element.getBoundingClientRect();
      setBox((current) => (current && current.top === rect.top && current.left === rect.left && current.width === rect.width && current.height === rect.height
        ? current : { top: rect.top, left: rect.left, width: rect.width, height: rect.height }));
    };
    measure();
    const timer = window.setInterval(measure, 250);
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [step, pathname]);

  // Steps that move on by themselves.
  useEffect(() => {
    if (!state || !step) return;
    const { advance } = step;
    if (advance === "click") {
      const onClick = (event: MouseEvent) => {
        if ((event.target as Element | null)?.closest?.(`[data-tour="${step.target}"]`)) window.setTimeout(tour.next, 0);
      };
      document.addEventListener("click", onClick, true);
      return () => document.removeEventListener("click", onClick, true);
    }
    if (advance === "project-page") {
      const match = PROJECT_PATH.exec(pathname);
      if (match) {
        tour.setPractice(match[1]);
        tour.next();
      }
      return;
    }
    if (typeof advance === "object") {
      const timer = window.setInterval(() => { if (document.querySelector(advance.appear)) tour.next(); }, 300);
      return () => window.clearInterval(timer);
    }
  }, [state, step, pathname]);

  if (!state || !step) return null;

  // The target is not on this page (or its dialog is not open): offer the way there.
  if (missing) {
    return (
      <div className="fixed right-4 bottom-4 z-[70]">
        <TourCard state={state}>
          <p className="text-xs text-muted-foreground">
            {!step.slot ? "This step is on another page."
              : step.advance === "next" ? "The dialog is closed. Click Next when you are done, or Back to repeat the last step."
              : "Open the dialog again from the previous step (Back), or Skip."}
          </p>
          {!step.slot && pathname !== hrefFor(step, state).split("?")[0] ? (
            <Link href={hrefFor(step, state)} className={buttonVariants({ size: "sm", className: "w-full" })}>Take me there</Link>
          ) : null}
        </TourCard>
      </div>
    );
  }
  if (step.slot || !box) return null;

  // Card below the target when it fits, otherwise above; kept on screen.
  const pad = 6;
  const below = box.top + box.height + GAP + 260 < window.innerHeight;
  const left = Math.min(Math.max(16, box.left), window.innerWidth - CARD_WIDTH - 16);
  const cardStyle: React.CSSProperties = below
    ? { top: box.top + box.height + GAP, left }
    : { bottom: window.innerHeight - box.top + GAP, left };

  return (
    <>
      <div aria-hidden className="pointer-events-none fixed z-[60] rounded-lg ring-2 ring-primary transition-all duration-150"
        style={{
          top: box.top - pad, left: box.left - pad, width: box.width + pad * 2, height: box.height + pad * 2,
          boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.4)",
        }} />
      <div className="fixed z-[70]" style={cardStyle}>
        <TourCard state={state} />
      </div>
    </>
  );
}
