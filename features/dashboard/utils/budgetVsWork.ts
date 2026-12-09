import type { HealthRow } from "@/features/dashboard/utils/projectHealth";
import type { BadgeTone } from "@/components/app/StatusBadge";

export type Verdict = { key: "ahead" | "slightly" | "missing" | "track" | "none"; short: string; tone: BadgeTone; note: string };

/** Plain verdict for one project: budget spent compared with work done (D-125, D-126). */
export function verdict(row: HealthRow): Verdict {
  const spent = row.spentPct ?? 0;
  const done = row.progressPct;
  if (done === null) return { key: "none", short: "No update", tone: "muted", note: "No progress update posted yet." };
  const gap = spent - done;
  if (gap >= 10) return { key: "ahead", short: `Ahead +${gap}%`, tone: "warning", note: `Spending is ${gap}% ahead of the work. Check early or extra purchases.` };
  if (gap >= 5) return { key: "slightly", short: `Ahead +${gap}%`, tone: "warning", note: `Spending is ${gap}% ahead of the work.` };
  if (gap <= -10) return { key: "missing", short: "Costs missing?", tone: "info", note: "Work is well ahead of spending. Some costs may not be recorded yet." };
  return { key: "track", short: "On track", tone: "success", note: "Spending is in step with the work." };
}

/** Spent minus done; projects with no update sort as 0. */
export function gapOf(row: HealthRow) {
  return (row.spentPct ?? 0) - (row.progressPct ?? row.spentPct ?? 0);
}

export function needsLook(row: HealthRow) {
  const key = verdict(row).key;
  return key === "ahead" || key === "slightly";
}
