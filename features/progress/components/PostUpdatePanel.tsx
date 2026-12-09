"use client";

import { useState } from "react";
import { createProgressUpdateAction } from "@/actions/progress";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/app/FormField";
import { useRunAction } from "@/components/app/useRunAction";
import { formatDate, manilaToday } from "@/lib/dates";
import { cn } from "@/lib/utils";

/** Site engineer posts the overall percent and what was done. Stays open beside the chart. */
export function PostUpdatePanel({
  projectId, last, daysSince,
}: {
  projectId: string;
  last: { percent: number; date: string } | null;
  daysSince: number | null;
}) {
  const [progressDate, setProgressDate] = useState(manilaToday());
  const [percent, setPercent] = useState(String(last?.percent ?? 0));
  const [summary, setSummary] = useState("");
  const [remarks, setRemarks] = useState("");
  const { pending, run } = useRunAction();
  const stale = daysSince === null || daysSince >= 7;
  const delta = last ? Math.round((Number(percent) - last.percent) * 10) / 10 : null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const ok = await run(() => createProgressUpdateAction({ projectId, progressDate, overallPercent: percent, summary, remarks }), {
      success: "Progress update posted.",
    });
    if (ok) { setSummary(""); setRemarks(""); }
  }

  return (
    <section aria-labelledby="post-update" className={cn("rounded-xl border bg-card shadow-xs", stale && "border-primary/40")}>
      <header className="border-b px-4 py-3">
        <h2 id="post-update" className="text-lg font-semibold text-brand-deep">Post an update</h2>
        <p className={cn("text-sm", stale ? "text-warning" : "text-muted-foreground")}>
          {daysSince === null ? "No updates yet" : daysSince === 0 ? "Last update was today" : `Last update was ${daysSince} ${daysSince === 1 ? "day" : "days"} ago`}
        </p>
      </header>
      <form onSubmit={submit} className="grid gap-4 p-4">
        <FormField label="Date" htmlFor="pu-date">
          <Input id="pu-date" name="progressDate" type="date" max={manilaToday()} value={progressDate} onChange={(e) => setProgressDate(e.target.value)} required className="h-11" />
        </FormField>
        <div className="grid gap-1.5">
          <label htmlFor="pu-percent" className="text-sm font-medium">Overall progress</label>
          <div className="flex items-center gap-3">
            <input type="range" min={0} max={100} step={1} value={Number(percent) || 0} onChange={(e) => setPercent(e.target.value)}
              aria-label="Overall progress slider" className="h-11 flex-1 accent-primary" />
            <div className="relative w-24">
              <Input id="pu-percent" name="overallPercent" type="number" min={0} max={100} step="0.01" value={percent} onChange={(e) => setPercent(e.target.value)}
                required className="h-11 pr-7 text-right font-semibold tabular-nums" />
              <span aria-hidden className="absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">%</span>
            </div>
          </div>
          {last ? (
            <p className={cn("text-xs", delta !== null && delta < 0 ? "text-danger" : "text-muted-foreground")}>
              Last: {last.percent}% on {formatDate(last.date).slice(0, 5)} · {delta === null ? "" : delta >= 0 ? `this update adds ${delta}%` : `this is ${-delta}% lower than the last update`}
            </p>
          ) : null}
        </div>
        <FormField label="What was done" htmlFor="pu-summary">
          <Textarea id="pu-summary" name="summary" value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={1000} required
            placeholder="e.g. Second-floor CHB walls 60% done" className="min-h-20" />
        </FormField>
        <FormField label="Remarks (optional)" htmlFor="pu-remarks">
          <Textarea id="pu-remarks" name="remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={600} placeholder="Delays, crew size, issues" />
        </FormField>
        <Button type="submit" size="lg" className="h-11 text-base" loading={pending}>{pending ? "Posting…" : "Post update"}</Button>
      </form>
    </section>
  );
}
