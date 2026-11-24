"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { cancelSiteRequestAction } from "@/actions/siteRequests";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/app/FormField";
import { Notice } from "@/components/app/PageHeader";
import { ResponsiveSheet } from "@/components/app/ResponsiveSheet";
import { StatusBadge } from "@/components/app/StatusBadge";
import { formatDate } from "@/lib/dates";
import { formatQuantity } from "@/lib/money";
import { cn } from "@/lib/utils";
import { PRIORITY_LABELS } from "@/features/purchasing/utils/purchaseStatus";
import { StageTimeline } from "@/features/site-requests/components/StageTimeline";
import { senderReady, type Sender } from "@/features/site-requests/components/SenderOnboarding";
import type { TrackerItem } from "@/features/site-requests/types";

type Filter = "all" | "mine" | "fix" | "open" | "done";

export function PublicTracker({
  items, mine, sender, onNeedSender, onEdit,
}: {
  items: TrackerItem[]; mine: number[]; sender: Sender; onNeedSender: () => void; onEdit: (item: TrackerItem) => void;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>(mine.length ? "mine" : "all");
  const [cancelling, setCancelling] = useState<TrackerItem | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const mineSet = new Set(mine);
  const counts = {
    all: items.length,
    mine: items.filter((item) => mineSet.has(item.requestNo)).length,
    fix: items.filter((item) => item.state === "returned").length,
    open: items.filter((item) => item.state === "active").length,
    done: items.filter((item) => ["done", "closed", "cancelled"].includes(item.state)).length,
  };
  const visible = items.filter((item) =>
    filter === "mine" ? mineSet.has(item.requestNo)
    : filter === "fix" ? item.state === "returned"
    : filter === "open" ? item.state === "active"
    : filter === "done" ? ["done", "closed", "cancelled"].includes(item.state) : true);
  const chips: { key: Filter; label: string }[] = [
    { key: "all", label: "All" }, { key: "mine", label: "Sent from this phone" }, { key: "fix", label: "Needs fixing" },
    { key: "open", label: "In progress" }, { key: "done", label: "Done" },
  ];

  return (
    <section aria-labelledby="tracker-heading" className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="tracker-heading" className="font-heading text-lg font-semibold text-brand-deep">Status tracker</h2>
        <Button variant="ghost" size="sm" className="h-9" loading={refreshing} onClick={() => startRefresh(() => router.refresh())}>
          {refreshing ? null : <RefreshCw aria-hidden />} Refresh
        </Button>
      </div>
      <div role="group" aria-label="Show" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {chips.map((chip) => (
          <button key={chip.key} type="button" aria-pressed={filter === chip.key} onClick={() => setFilter(chip.key)}
            className={cn("min-h-10 shrink-0 rounded-full border px-3.5 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              filter === chip.key ? "border-primary bg-brand-soft font-semibold text-primary" : "border-input bg-card",
              chip.key === "fix" && counts.fix > 0 && filter !== chip.key && "border-danger/40 text-danger")}>
            {chip.label} <span className="tabular-nums">({counts[chip.key]})</span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="rounded-xl border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
          {filter === "mine" ? "Nothing sent from this phone yet." : "Nothing here."}
        </p>
      ) : (
        <ul className="grid gap-3">
          {visible.map((item) => (
            <li key={item.id} className={cn("grid gap-3 rounded-xl border bg-card p-4 shadow-xs", item.state === "returned" && "border-danger/40")}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{item.itemName}</p>
                  <p className="text-sm tabular-nums">{formatQuantity(item.quantity)} {item.unit}
                    <span className="text-muted-foreground"> · #{item.requestNo} · {PRIORITY_LABELS[item.priority]}</span></p>
                </div>
                <StatusBadge label={item.label} tone={item.tone} />
              </div>
              {item.state !== "cancelled" ? <StageTimeline item={item} /> : null}
              <p className="text-xs text-muted-foreground">
                By {item.by}{item.source === "site" ? " (site)" : ""} · {formatDate(item.createdAt.slice(0, 10))} · needed {formatDate(item.neededBy)}
                {item.delivered > 0 ? <> · <strong className="text-foreground">{formatQuantity(item.delivered)} of {formatQuantity(item.quantity)} {item.unit} arrived</strong>{item.lastDelivery ? `, last ${formatDate(item.lastDelivery)}` : ""}</> : null}
              </p>
              {item.reason ? (
                <p className={cn("text-sm", item.state === "returned" ? "text-danger" : "text-muted-foreground")}>
                  {item.state === "returned" ? "CEO: " : item.state === "cancelled" ? "Cancelled: " : "Closed: "}{item.reason}
                </p>
              ) : null}
              {item.canEdit || item.canCancel ? (
                <div className="flex flex-wrap gap-2">
                  {item.canEdit ? <Button className="h-11" onClick={() => onEdit(item)}>Edit &amp; resend</Button> : null}
                  {item.canCancel ? (
                    <Button variant="ghost" className="h-11" onClick={() => (senderReady(sender) ? setCancelling(item) : onNeedSender())}>Cancel request</Button>
                  ) : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {cancelling ? <CancelSheet item={cancelling} sender={sender} onClose={() => setCancelling(null)} /> : null}
    </section>
  );
}

function CancelSheet({ item, sender, onClose }: { item: TrackerItem; sender: Sender; onClose: () => void }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function confirm() {
    setError(null);
    startTransition(async () => {
      const result = await cancelSiteRequestAction({ id: item.id, version: item.version, ...sender, reason });
      if (!result.ok) return setError(result.error);
      toast.success(`Request #${item.requestNo} cancelled.`);
      onClose();
      router.refresh();
    });
  }

  return (
    <ResponsiveSheet size="sm" title={`Cancel request #${item.requestNo}?`} onClose={onClose} dismissible={!pending}
      description={`${formatQuantity(item.quantity)} ${item.unit} of ${item.itemName}. It stays in the list as cancelled.`}
      footer={
        <div className="grid gap-2">
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <Button variant="destructive" size="lg" className="h-12 w-full text-base" loading={pending} disabled={!reason.trim()} onClick={confirm}>
            {pending ? "Cancelling…" : "Cancel request"}
          </Button>
        </div>
      }>
      <FormField label="Why cancel?" htmlFor="cancel-reason">
        <Textarea id="cancel-reason" value={reason} maxLength={900} autoFocus onChange={(e) => setReason(e.target.value)} />
      </FormField>
    </ResponsiveSheet>
  );
}
