"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { voidProgressUpdateAction } from "@/actions/progress";
import { Button } from "@/components/ui/button";
import { ReasonDialog } from "@/components/app/ReasonDialog";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useRunAction } from "@/components/app/useRunAction";
import { formatDate, manilaToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { pointsChange, spendStatus, type SeriesPoint } from "@/features/progress/utils/progressSeries";
import { ProgressChart } from "@/features/progress/components/ProgressChart";
import { PostUpdatePanel } from "@/features/progress/components/PostUpdatePanel";
import { ProgressUpdateDialog } from "@/features/progress/components/ProgressUpdateDialog";
import type { ProgressUpdateRow } from "@/types/app";
import { Pagination, usePagination } from "@/components/app/Pagination";
import { SearchField } from "@/components/app/ListControls";

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** Progress tab: chart of work done vs spent, the update history, and the post-an-update panel. */
export function ProgressList({
  projectId, updates, canEdit, names, series, spentPct, withExpenses,
}: {
  projectId: string;
  updates: ProgressUpdateRow[];
  canEdit: boolean;
  names: Record<string, string>;
  series: SeriesPoint[];
  spentPct: number | null;
  /** True when the viewer may see Accounting's expenses (CEO), so labor and other costs are in "Spent". */
  withExpenses: boolean;
}) {
  const [editing, setEditing] = useState<ProgressUpdateRow | null>(null);
  const [voiding, setVoiding] = useState<ProgressUpdateRow | null>(null);
  const { pending, run } = useRunAction();
  const latest = updates.find((update) => !update.voided_at);
  const latestPct = latest ? Number(latest.overall_percent) : null;
  const ahead = spentPct !== null && latestPct !== null && spentPct - latestPct >= 5;
  const status = spendStatus(latestPct, spentPct);
  const StatusIcon = status?.tone === "warn" ? AlertTriangle : status?.tone === "info" ? Info : CheckCircle2;
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = updates.filter((update) => !needle || `${update.summary} ${update.remarks ?? ""} ${formatDate(update.progress_date)}`.toLowerCase().includes(needle));
  const pages = usePagination(shown, { pageSize: 5, resetKey: needle });

  return (
    <div className={cn("grid items-start gap-4", canEdit && "lg:grid-cols-[minmax(0,1fr)_340px]")}>
      <div className="grid gap-4">
        <section aria-labelledby="chart-heading" className="rounded-xl border bg-card p-4 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="chart-heading" className="text-lg font-semibold text-brand-deep">Work done vs money spent</h2>
              <p className="text-sm text-muted-foreground">
                {withExpenses
                  ? "Spent = orders with a PO or payment, plus approved labor and other expenses, as a share of the cost budget. Same as Cost tracking."
                  : "Spent = orders with a PO or payment, as a share of the cost budget. Labor and other expenses are not shown to engineers."}
              </p>
            </div>
            <dl className="flex gap-5">
              <div><dt className="text-xs text-muted-foreground">Work done</dt><dd className="font-heading text-2xl font-semibold text-primary tabular-nums">{latestPct ?? "—"}%</dd></div>
              <div><dt className="text-xs text-muted-foreground">Spent</dt><dd className={cn("font-heading text-2xl font-semibold tabular-nums", ahead ? "text-danger" : "text-brand-deep")}>{spentPct === null ? "—" : Math.round(spentPct)}%</dd></div>
            </dl>
          </div>
          {status ? (
            <p className={cn("mt-3 flex items-start gap-2 rounded-lg px-3 py-2 text-sm",
              status.tone === "warn" ? "bg-warning-soft text-warning" : status.tone === "info" ? "bg-info-soft text-info" : "bg-success-soft text-success")}>
              <StatusIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>{status.text}</span>
            </p>
          ) : null}
          <div className="mt-3"><ProgressChart points={series} spentLabel={withExpenses ? "Spent (orders and approved expenses)" : "Spent (orders with a PO or payment)"} /></div>
        </section>

        <section aria-labelledby="updates-heading" className="rounded-xl border bg-card shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
            <h2 id="updates-heading" className="text-lg font-semibold text-brand-deep">Updates</h2>
            {updates.length > 5 ? <SearchField value={query} onChange={setQuery} placeholder="Search updates" label="Search updates" /> : null}
          </div>
          {updates.length === 0 ? <p className="px-4 py-8 text-center text-sm text-muted-foreground">No progress updates yet.</p> : shown.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">No update matches.</p>
          ) : (
            <ul className="divide-y">
              {pages.pageItems.map((update) => {
                const change = update.voided_at ? null : pointsChange(updates, update);
                return (
                  <li key={update.id} className="grid grid-cols-[4rem_minmax(0,1fr)] gap-3 px-4 py-3">
                    <div>
                      <p className={cn("font-heading text-xl font-semibold tabular-nums", update.voided_at ? "text-muted-foreground line-through" : "text-brand-deep")}>
                        {Number(update.overall_percent)}%
                      </p>
                      {change !== null ? <p className="text-xs font-medium text-primary tabular-nums">{change >= 0 ? "+" : ""}{change}% since last</p> : null}
                    </div>
                    <div className="grid gap-0.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="flex items-center gap-2 text-xs text-muted-foreground">
                          {formatDate(update.progress_date)} · {names[update.submitted_by] ?? "Unknown"}
                          {update.voided_at ? <StatusBadge label="Voided" tone="muted" /> : null}
                        </p>
                        {canEdit && !update.voided_at ? (
                          <div className="flex gap-1">
                            <Button size="sm" variant="ghost" className="text-primary" onClick={() => setEditing(update)}>Edit</Button>
                            <Button size="sm" variant="ghost" onClick={() => setVoiding(update)}>Void</Button>
                          </div>
                        ) : null}
                      </div>
                      {update.voided_at ? <p className="text-sm text-muted-foreground">Reason: {update.void_reason}</p> : (
                        <>
                          <p className="text-sm whitespace-pre-wrap">{update.summary}</p>
                          {update.remarks ? <p className="text-sm whitespace-pre-wrap text-muted-foreground">{update.remarks}</p> : null}
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="px-3"><Pagination {...pages} label="updates" /></div>
        </section>
      </div>

      {canEdit ? (
        <div className="lg:sticky lg:top-6">
          <PostUpdatePanel projectId={projectId}
            last={latest ? { percent: Number(latest.overall_percent), date: latest.progress_date } : null}
            daysSince={latest ? daysBetween(latest.progress_date, manilaToday()) : null} />
        </div>
      ) : null}

      {editing ? (
        <ProgressUpdateDialog open onOpenChange={(open) => !open && setEditing(null)} projectId={projectId} update={editing}
          lastPercent={latestPct} />
      ) : null}
      <ReasonDialog open={Boolean(voiding)} onOpenChange={(open) => !open && setVoiding(null)} title="Void progress update"
        description="It stays in history, marked as voided." confirmLabel="Void update" requireReason destructive pending={pending}
        onConfirm={(reason) =>
          voiding ? run(() => voidProgressUpdateAction({ id: voiding.id, version: voiding.version, reason }), { success: "Update voided." }) : Promise.resolve(false)
        } />
    </div>
  );
}
