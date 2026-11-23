import type { Cents } from "@/lib/money";
import type { CostLine } from "@/features/costs/utils/costSummary";

const PLANNED_ONLY = new Set(["labor", "subcontract"]);

export type ScopeRow = {
  label: string;
  plannedCents: Cents;
  actualCents: Cents;
  committedCents: Cents;
  pendingCents: Cents;
  usedPct: number | null;
  leftCents: Cents;
  plannedOnly: boolean;
  watch: { text: string; tone: "danger" | "success" | "muted" };
  lines: CostLine[];
};

/** Cost lines grouped by BOQ scope, with a one-line watch note per scope. */
export function scopeRows(lines: CostLine[]): ScopeRow[] {
  const groups = new Map<string, CostLine[]>();
  for (const line of lines) {
    const label = line.boqLabel ?? "Outside the estimate";
    groups.set(label, [...(groups.get(label) ?? []), line]);
  }
  return [...groups.entries()].map(([label, group]) => {
    const sum = (pick: (line: CostLine) => Cents) => group.reduce((total, line) => total + pick(line), 0);
    const planned = sum((line) => line.plannedCents);
    const actual = sum((line) => line.actualCents);
    const committed = sum((line) => line.committedCents);
    const pending = sum((line) => line.pendingCents);
    const used = actual + committed + pending;
    const plannedOnly = group.every((line) => line.category !== null && PLANNED_ONLY.has(line.category)) && used === 0;
    const usedPct = planned > 0 && !plannedOnly ? Math.round((used / planned) * 100) : null;
    const above = group.filter((line) => line.aboveEstimate).length;

    let watch: ScopeRow["watch"] = { text: "Within plan", tone: "success" };
    if (label === "Outside the estimate") watch = { text: "Unplanned purchases", tone: "danger" };
    else if (plannedOnly) watch = { text: "Planned only", tone: "muted" };
    else if (usedPct !== null && usedPct > 100) watch = { text: "Over plan", tone: "danger" };
    else if (above > 0) watch = { text: `${above} ${above === 1 ? "request" : "requests"} above plan`, tone: "danger" };
    else if (usedPct !== null && usedPct >= 95) watch = { text: "Almost fully used", tone: "danger" };

    return { label, plannedCents: planned, actualCents: actual, committedCents: committed, pendingCents: pending, usedPct, leftCents: planned - used, plannedOnly, watch, lines: group };
  });
}
