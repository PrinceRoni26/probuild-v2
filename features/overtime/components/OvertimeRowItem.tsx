"use client";

import { useState } from "react";
import { cancelOvertimeAction, reviewOvertimeAction } from "@/actions/overtime";
import { Button } from "@/components/ui/button";
import { ReasonDialog } from "@/components/app/ReasonDialog";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useConfirm } from "@/components/app/useConfirm";
import { useRunAction } from "@/components/app/useRunAction";
import { formatDate } from "@/lib/dates";
import { hoursLabel, OVERTIME_STATUS, timeLabel, type OvertimeStatus } from "@/features/overtime/utils/overtime";
import type { OvertimeItem } from "@/features/overtime/server/getOvertime";

/** One overtime request: when, how long, who, why, status, and the actions this viewer may take. */
export function OvertimeRowItem({ item, viewerId, isCeo, showPerson, onEdit }: {
  item: OvertimeItem; viewerId: string; isCeo: boolean; showPerson: boolean; onEdit: (item: OvertimeItem) => void;
}) {
  const [returning, setReturning] = useState(false);
  const { pending, run, isRunning } = useRunAction();
  const { confirm, confirmDialog } = useConfirm();
  const status = OVERTIME_STATUS[item.status as OvertimeStatus] ?? OVERTIME_STATUS.submitted;
  const mine = item.requester_id === viewerId;
  const open = item.status === "submitted" || item.status === "returned";

  async function cancel() {
    const ok = await confirm({ title: `Cancel overtime #${item.request_no}?`, description: "It stays in your list as cancelled.", confirmLabel: "Cancel request", destructive: true });
    if (ok) run(() => cancelOvertimeAction({ id: item.id, version: item.version }), { success: "Overtime cancelled.", key: "cancel" });
  }

  return (
    <li className="grid gap-2 px-4 py-3 transition-colors hover:bg-muted/40 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-4">
      <div className="min-w-0">
        <p className="font-medium">
          <span className="text-xs text-muted-foreground">#{item.request_no} · </span>
          {formatDate(item.work_date)} · {timeLabel(item.start_time)} – {timeLabel(item.end_time)}
          <span className="font-semibold tabular-nums"> · {hoursLabel(item.hours)}</span>
        </p>
        <p className="text-sm text-muted-foreground">
          {showPerson ? `${item.requesterName} · ` : ""}{item.projectName ?? "Office / no project"} · {item.reason}
        </p>
        {item.status === "returned" && item.return_reason ? <p className="text-sm text-danger">CEO: {item.return_reason}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2 md:justify-end">
        <StatusBadge {...status} />
        {mine && open ? (
          <>
            <Button size="sm" variant={item.status === "returned" ? "default" : "outline"} onClick={() => onEdit(item)}>
              {item.status === "returned" ? "Fix & resend" : "Edit"}
            </Button>
            <Button size="sm" variant="ghost" onClick={cancel} loading={isRunning("cancel")}>Cancel</Button>
          </>
        ) : null}
        {isCeo && item.status === "submitted" ? (
          <>
            <Button size="sm" loading={isRunning("approve")} disabled={pending}
              onClick={() => run(() => reviewOvertimeAction({ id: item.id, version: item.version, decision: "approve" }), { success: "Overtime approved.", key: "approve" })}>
              Approve
            </Button>
            <Button size="sm" variant="outline" disabled={pending} onClick={() => setReturning(true)}>Return</Button>
          </>
        ) : null}
      </div>
      <ReasonDialog open={returning} onOpenChange={setReturning} title={`Return overtime #${item.request_no}`} requireReason pending={pending}
        description={`${item.requesterName} gets it back to fix and resend.`} confirmLabel="Return request"
        onConfirm={(reason) => run(() => reviewOvertimeAction({ id: item.id, version: item.version, decision: "return", reason }),
          { success: "Overtime returned.", onSuccess: () => setReturning(false) })} />
      {confirmDialog}
    </li>
  );
}
