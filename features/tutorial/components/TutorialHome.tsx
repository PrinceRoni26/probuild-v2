"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileSpreadsheet, PlayCircle, RotateCcw } from "lucide-react";
import { restartPracticeAction } from "@/actions/tutorial";
import { Button, buttonVariants } from "@/components/ui/button";
import { Notice } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useConfirm } from "@/components/app/useConfirm";
import { useRunAction } from "@/components/app/useRunAction";
import { LESSONS, type Lesson } from "@/features/tutorial/utils/tourSteps";
import { tour, useDoneLessons, useTour } from "@/features/tutorial/hooks/useTour";

const EXCEL_MAP: [string, string][] = [
  ["DE sheet: one block per item (Item no., Description, Qty, Unit)", "A BOQ item (Add BOQ item)"],
  ["DE rows under A. MATERIAL COST, B. LABOR, C. EQUIPMENT", "Lines from Add material (Ctrl+K / ⌘K)"],
  ["Quantities solved on paper or in spare cells", "Your notepad per material (it calculates each line)"],
  ["10% CP, 10% OCM, 2% VAT (rows E, F, G)", "Edit pricing"],
  ["BOQ sheet: DISCOUNT and GRAND TOTAL (VAT EXCLUSIVE)", "Edit pricing, and the totals bar"],
  ["BOQ sheet with EXCLUSIONS and TERMS", "Generate PDF → Open PDF"],
  ["DE sheet as a printout", "Generate PDF → Detailed PDF"],
  ["Saving the file and sending it to the CEO", "Saves itself · Submit to CEO"],
];

/**
 * The estimator's Tutorial page (D-139): four lessons, each a guided tour on the real screens using a
 * practice project only they see, with the matching place in the VACK Excel at every step.
 */
export function TutorialHome({ practice }: { practice: { id: string; name: string } | null }) {
  const router = useRouter();
  const running = useTour();
  const done = useDoneLessons();
  const { run, isRunning } = useRunAction();
  const { confirm, confirmDialog } = useConfirm();

  function start(lesson: Lesson) {
    const practiceId = lesson.needsPractice ? practice?.id ?? null : null;
    tour.start(lesson.id, practiceId);
    router.push(lesson.id === "project" ? "/projects" : `/projects/${practiceId}?tab=estimate`);
  }

  async function startOver() {
    const ok = await confirm({
      title: "Start the practice over?",
      description: "Your practice project is archived (only you ever saw it) and lesson 1 starts again with a new one.",
      confirmLabel: "Start over",
    });
    if (!ok) return;
    const restarted = await run(() => restartPracticeAction(), { key: "restart" });
    if (restarted) start(LESSONS[0]);
  }

  return (
    <div className="grid gap-6">
      {running ? (
        <Notice>
          A lesson is running: {LESSONS.find((lesson) => lesson.id === running.lesson)?.title}.{" "}
          <button type="button" className="font-medium underline underline-offset-2" onClick={tour.exit}>Stop it</button>
        </Notice>
      ) : null}

      <section className="grid gap-3 rounded-xl border bg-card p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Your practice project</h2>
            <p className="text-sm text-muted-foreground">
              Only you can see it. It never reaches the CEO, the dashboards or any total, and submitting it only pretends.
            </p>
          </div>
          {practice ? (
            <div className="flex flex-wrap gap-2">
              <Link href={`/projects/${practice.id}?tab=estimate`} className={buttonVariants({ variant: "outline" })}>Open {practice.name}</Link>
              <Button variant="ghost" onClick={startOver} loading={isRunning("restart")}><RotateCcw /> Start over</Button>
            </div>
          ) : (
            <StatusBadge label="Made in lesson 1" tone="muted" />
          )}
        </div>
      </section>

      <ol className="grid gap-3 sm:grid-cols-2">
        {LESSONS.map((lesson) => {
          const blocked = lesson.needsPractice && !practice;
          const finished = done.includes(lesson.id);
          return (
            <li key={lesson.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold">{lesson.title}</h3>
                {finished ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-success"><CheckCircle2 className="size-4" aria-hidden /> Done</span>
                ) : null}
              </div>
              <p className="text-sm text-muted-foreground">{lesson.summary}</p>
              <p className="text-xs text-muted-foreground">{lesson.steps.length} steps</p>
              <Button className="mt-auto w-full sm:w-fit" variant={finished ? "outline" : "default"} disabled={blocked} onClick={() => start(lesson)}>
                <PlayCircle /> {blocked ? "Do lesson 1 first" : finished ? "Run it again" : "Start lesson"}
              </Button>
            </li>
          );
        })}
      </ol>

      <section className="grid gap-3 rounded-xl border bg-card p-4 shadow-xs">
        <h2 className="flex items-center gap-2 font-semibold"><FileSpreadsheet className="size-5 text-primary" aria-hidden /> From the Excel to the app</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b">
                <th className="py-2 pr-4 text-left font-medium">In the VACK Excel</th>
                <th className="py-2 text-left font-medium">In the app</th>
              </tr>
            </thead>
            <tbody>
              {EXCEL_MAP.map(([excel, app]) => (
                <tr key={excel} className="border-b last:border-b-0">
                  <td className="py-2 pr-4">{excel}</td>
                  <td className="py-2 font-medium">{app}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {confirmDialog}
    </div>
  );
}
