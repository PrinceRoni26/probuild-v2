"use client";

import { useState } from "react";
import { ImageIcon, Phone } from "lucide-react";
import { dismissSiteLineAction, dismissSiteRequestAction, getSitePhotoUrlAction } from "@/actions/siteRequests";
import { Button } from "@/components/ui/button";
import { AttentionCount } from "@/components/app/StatusBadge";
import { ReasonDialog } from "@/components/app/ReasonDialog";
import { useRunAction } from "@/components/app/useRunAction";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatQuantity } from "@/lib/money";
import { PurchaseRequestDialog, type PlannedLineOption } from "@/features/purchasing/components/PurchaseRequestDialog";
import type { PersonOption } from "@/types/app";
import type { SiteRequestLineRow, SiteRequestWithLines } from "@/features/site-requests/types";

type Open =
  | null
  | { kind: "forward"; request: SiteRequestWithLines; line: SiteRequestLineRow }
  | { kind: "dismissLine"; line: SiteRequestLineRow }
  | { kind: "dismissAll"; request: SiteRequestWithLines };

/** Site engineer: no-login requests from the site, to check and send on to the CEO (D-034). */
export function SiteRequestsPanel({
  requests, projectId, projectName, plannedLines, purchasers, canAct,
}: {
  requests: SiteRequestWithLines[];
  projectId: string;
  projectName: string;
  plannedLines: PlannedLineOption[];
  purchasers: PersonOption[];
  canAct: boolean;
}) {
  const [open, setOpen] = useState<Open>(null);
  const { pending, run } = useRunAction();
  const photos = useRunAction();
  const close = (value: boolean) => !value && setOpen(null);

  async function viewPhoto(id: string) {
    await photos.run(() => getSitePhotoUrlAction({ id }), { onSuccess: ({ url }) => window.open(url, "_blank", "noopener") });
  }

  if (requests.length === 0) return null;
  return (
    <section aria-labelledby="site-requests-heading" className="grid gap-3 rounded-xl border border-attention/70 bg-card p-4 shadow-xs ring-1 ring-attention/30">
      <div>
        <h2 id="site-requests-heading" className="flex items-center gap-2 text-lg font-semibold text-brand-deep">
          From site <AttentionCount count={requests.reduce((n, r) => n + r.lines.filter((l) => l.status === "open").length, 0)} />
        </h2>
        <p className="text-sm text-muted-foreground">Sent without login. Check each item, then send it to the CEO or dismiss it.</p>
      </div>

      {requests.map((request) => (
        <article key={request.id} className="grid gap-3 rounded-lg border bg-muted/20 p-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-semibold">Site request #{request.request_no} · {request.requester_name}</p>
              <p className="text-xs text-muted-foreground">
                Sent {formatDateTime(request.created_at)} · needed by {formatDate(request.needed_by)}
              </p>
            </div>
            <a href={`tel:${request.requester_phone}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
              <Phone aria-hidden className="size-4" /> {request.requester_phone}
            </a>
          </div>
          {request.notes ? <p className="text-sm">{request.notes}</p> : null}
          {request.photos.length ? (
            <div className="flex flex-wrap gap-2">
              {request.photos.map((photo, index) => (
                <Button key={photo.id} size="sm" variant="outline" onClick={() => viewPhoto(photo.id)} loading={photos.pending}>
                  <ImageIcon aria-hidden /> Photo {index + 1}
                </Button>
              ))}
            </div>
          ) : null}

          <ul className="divide-y rounded-lg border bg-card">
            {request.lines.map((line) => (
              <li key={line.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{line.item_name}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">{formatQuantity(line.quantity)} {line.unit}
                    {line.status === "forwarded" ? " · sent to the CEO" : line.status === "dismissed" ? ` · dismissed: ${line.dismiss_reason}` : ""}
                  </p>
                </div>
                {canAct && line.status === "open" ? (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => setOpen({ kind: "forward", request, line })}>Send to CEO</Button>
                    <Button size="sm" variant="ghost" onClick={() => setOpen({ kind: "dismissLine", line })}>Dismiss</Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
          {canAct && request.lines.filter((line) => line.status === "open").length > 1 ? (
            <Button size="sm" variant="ghost" className="justify-self-start" onClick={() => setOpen({ kind: "dismissAll", request })}>
              Dismiss the rest
            </Button>
          ) : null}
        </article>
      ))}

      {open?.kind === "forward" ? (
        <PurchaseRequestDialog open onOpenChange={close} purchasers={purchasers}
          mode={{
            kind: "create", projectId, projectName, plannedLines,
            preset: {
              estimateItemId: null, itemName: open.line.item_name, unit: open.line.unit,
              quantity: String(Number(open.line.quantity)), neededBy: open.request.needed_by, siteLineId: open.line.id,
              notes: `From site request #${open.request.request_no} by ${open.request.requester_name} (${open.request.requester_phone})${open.request.notes ? `: ${open.request.notes}` : ""}`.slice(0, 1000),
            },
          }} />
      ) : null}
      <ReasonDialog open={open?.kind === "dismissLine"} onOpenChange={close} title="Dismiss this item" requireReason pending={pending}
        description="It will not be requested. The reason is kept with the site request." confirmLabel="Dismiss item"
        onConfirm={(reason) => open?.kind === "dismissLine"
          ? run(() => dismissSiteLineAction({ lineId: open.line.id, reason }), { success: "Item dismissed." })
          : Promise.resolve(false)} />
      <ReasonDialog open={open?.kind === "dismissAll"} onOpenChange={close} title="Dismiss the remaining items" requireReason pending={pending}
        description="Items you already sent to the CEO are not affected." confirmLabel="Dismiss items"
        onConfirm={(reason) => open?.kind === "dismissAll"
          ? run(() => dismissSiteRequestAction({ id: open.request.id, version: open.request.version, reason }), { success: "Site request dismissed." })
          : Promise.resolve(false)} />
    </section>
  );
}
