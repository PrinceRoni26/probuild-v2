import Link from "next/link";
import type { GmeaProject } from "@/features/gmea-projects/types";
import { buildProjectMetricRecords, buildProjectMetricTotals, formatProjectMetric, PROJECT_METRICS } from "@/features/gmea-projects/utils/projectMetrics";

export default function GmeaProjectMetricSummary({ projects }: { projects: GmeaProject[] }) {
  const totals = buildProjectMetricTotals(buildProjectMetricRecords(projects));
  return <section aria-label="Project summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
    {PROJECT_METRICS.map(metric => <Link key={metric.id} href={`/gmea-projects/summary/${metric.id}`}
      className="group min-w-0 rounded-xl border bg-card p-4 shadow-xs transition-colors hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
      <div className="flex items-start justify-between gap-2"><p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{metric.label}</p></div>
      <p className={`mt-1.5 wrap-break-word text-xl font-semibold tracking-tight tabular-nums ${metric.id === "loss" ? "text-danger" : metric.id === "profit" ? "text-success" : "text-foreground"}`}>{formatProjectMetric(totals[metric.id], metric.id)}</p>
      <p className="mt-1 text-xs text-muted-foreground">{metric.hint}</p>
    </Link>)}
  </section>;
}
