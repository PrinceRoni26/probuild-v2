"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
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
import { StageTimeline } from "@/features/site-requests/components/StageTimeline";
import { senderReady, type Sender } from "@/features/site-requests/components/SenderOnboarding";
import type { TrackerItem } from "@/features/site-requests/types";
import { Pagination, usePagination } from "@/components/app/Pagination";
import { SearchField } from "@/components/app/ListControls";

type Filter = "all" | "ceo" | "approved" | "ordered" | "on_the_way" | "delivered";

/** Which stage chip a request belongs to. Returned waits on the CEO; cancelled/closed show only under All. */
function stageOf(item: TrackerItem): Exclude<Filter, "all"> | null {
  if (item.state === "cancelled" || item.state === "closed") return null;
  if (item.state === "returned") return "ceo";
  return (["ceo", "approved", "ordered", "on_the_way", "delivered"] as const)[Math.min(item.step, 4)];
}

const CHIPS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" }, { key: "ceo", label: "With CEO" }, { key: "approved", label: "Approved" },
  { key: "ordered", label: "Ordered" }, { key: "on_the_way", label: "On the way" }, { key: "delivered", label: "Delivered" },
];

export function PublicTracker({
  items, sender, onNeedSender, onEdit,
}: {
  items: TrackerItem[]; sender: Sender; onNeedSender: () => void; onEdit: (item: TrackerItem) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [cancelling, setCancelling] = useState<TrackerItem | null>(null);
  const count = (key: Filter) => (key === "all" ? items.length : items.filter((item) => stageOf(item) === key).length);
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const visible = items.filter((item) => (filter === "all" || stageOf(item) === filter) && (!needle || `${item.itemName} #${item.requestNo}`.toLowerCase().includes(needle)));
  const pages = usePagination(visible, { pageSize: 5, resetKey: `${filter}|${needle}` });
  const returned = items.filter((item) => item.state === "returned").length;

  return (
    <section aria-labelledby="tracker-heading" className="grid gap-3">
      <h2 id="tracker-heading" className="font-heading text-lg font-semibold text-brand-deep">Status</h2>
      <div role="group" aria-label="Filter by stage" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {CHIPS.map((chip) => (
          <button key={chip.key} type="button" aria-pressed={filter === chip.key} onClick={() => setFilter(chip.key)}
            className={cn("min-h-10 shrink-0 rounded-full border px-3.5 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              filter === chip.key ? "border-primary bg-brand-soft font-semibold text-primary" : "border-input bg-card hover:bg-muted",
              chip.key === "ceo" && returned > 0 && filter !== chip.key && "border-danger/40 text-danger")}>
            {chip.label} <span className="tabular-nums">({count(chip.key)})</span>
          </button>
        ))}
      </div>
      {items.length > 5 ? <SearchField value={query} onChange={setQuery} placeholder="Item or #request" label="Search requests" className="sm:max-w-none" /> : null}

      {visible.length === 0 ? (
        <p className="rounded-xl border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
          Nothing here.
        </p>
      ) : (
        <><ul className="grid gap-3">
          {pages.pageItems.map((item) => (
            <li key={item.id} className={cn("grid gap-3 rounded-xl border bg-card p-4 shadow-xs", item.state === "returned" && "border-danger/40")}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{item.itemName}</p>
                  <p className="text-sm tabular-nums">{formatQuantity(item.quantity)} {item.unit}
                    <span className="text-muted-foreground"> · #{item.requestNo}</span></p>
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
        <Pagination {...pages} label="requests" /></>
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
