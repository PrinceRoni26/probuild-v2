"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { voidProgressUpdateAction } from "@/actions/progress";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/app/PageHeader";
import { ReasonDialog } from "@/components/app/ReasonDialog";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useRunAction } from "@/components/app/useRunAction";
import { formatDate, formatDateTime } from "@/lib/dates";
import { ProgressUpdateDialog } from "@/features/progress/components/ProgressUpdateDialog";
import type { ProgressUpdateRow } from "@/types/app";

export function ProgressList({
  projectId, updates, canEdit, names,
}: {
  projectId: string;
  updates: ProgressUpdateRow[];
  canEdit: boolean;
  names: Record<string, string>;
}) {
  const [editing, setEditing] = useState<ProgressUpdateRow | "new" | null>(null);
  const [voiding, setVoiding] = useState<ProgressUpdateRow | null>(null);
  const { pending, run } = useRunAction();
  const latest = updates.find((update) => !update.voided_at);

  return (
    <div className="grid gap-3">
      {canEdit ? (
        <Button className="justify-self-start" onClick={() => setEditing("new")}>
          <Plus /> Post progress update
        </Button>
      ) : null}
      {updates.length === 0 ? <EmptyState title="No progress updates yet." /> : null}
      {updates.map((update) => (
        <article key={update.id} className={`grid gap-1 rounded-xl border bg-card p-4 shadow-xs ${update.voided_at ? "opacity-60" : ""}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-lg font-semibold tabular-nums">{Number(update.overall_percent)}%</span>
              <span className="text-sm text-muted-foreground">{formatDate(update.progress_date)}</span>
              {update.voided_at ? <StatusBadge label="Voided" tone="muted" /> : null}
            </div>
            {canEdit && !update.voided_at ? (
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => setEditing(update)}>Edit</Button>
                <Button size="sm" variant="ghost" onClick={() => setVoiding(update)}>Void</Button>
              </div>
            ) : null}
          </div>
          <p className="text-sm whitespace-pre-wrap">{update.summary}</p>
          {update.remarks ? <p className="text-sm text-muted-foreground whitespace-pre-wrap">{update.remarks}</p> : null}
          <p className="text-xs text-muted-foreground">
            {names[update.submitted_by] ?? "Unknown"} · {formatDateTime(update.created_at)}
            {update.voided_at ? ` · voided: ${update.void_reason}` : ""}
          </p>
        </article>
      ))}

      {editing ? (
        <ProgressUpdateDialog
          open
          onOpenChange={(open) => !open && setEditing(null)}
          projectId={projectId}
          update={editing === "new" ? undefined : editing}
          lastPercent={latest ? Number(latest.overall_percent) : null}
        />
      ) : null}
      <ReasonDialog
        open={Boolean(voiding)}
        onOpenChange={(open) => !open && setVoiding(null)}
        title="Void progress update"
        description="It stays in history, marked as voided."
        confirmLabel="Void update"
        requireReason
        destructive
        pending={pending}
        onConfirm={(reason) =>
          voiding
            ? run(() => voidProgressUpdateAction({ id: voiding.id, version: voiding.version, reason }), { success: "Update voided." })
            : Promise.resolve(false)
        }
      />
    </div>
  );
}
