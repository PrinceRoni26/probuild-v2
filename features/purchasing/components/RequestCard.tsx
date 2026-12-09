import Link from "next/link";
import { StatusBadge } from "@/components/app/StatusBadge";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatQuantity } from "@/lib/money";
import { personName } from "@/features/projects/utils/people";
import { PRIORITY_LABELS, requesterLabel, requestStatusMeta, requestQuantities, type PurchaseViewer } from "@/features/purchasing/utils/purchaseStatus";
import { RequestActions } from "@/features/purchasing/components/RequestActions";
import { OrderRow } from "@/features/purchasing/components/OrderRow";
import { RequestPhotosButton } from "@/features/purchasing/components/RequestPhotosButton";
import type { PlannedLineOption } from "@/features/purchasing/components/PurchaseRequestDialog";
import type { PersonOption, RequestWithOrders } from "@/types/app";

export function RequestCard({
  request, viewer, people, projectName, plannedLines = [], embedded = false,
}: {
  request: RequestWithOrders;
  viewer: PurchaseViewer;
  people: PersonOption[];
  /** Shown (and linked) when the card is listed outside its project. */
  projectName?: string;
  plannedLines?: PlannedLineOption[];
  /** Opened from a Request history row: the row already shows the number, item and status. */
  embedded?: boolean;
}) {
  const status = requestStatusMeta(request);
  const q = requestQuantities(request);

  return (
    <article className={embedded ? "grid gap-3" : "grid gap-3 rounded-xl border bg-card p-4 shadow-xs"}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {embedded ? null : <span className="text-xs text-muted-foreground">#{request.request_no}</span>}
            {embedded ? null : <h3 className="font-medium">{request.item_name}</h3>}
            {!request.estimate_item_id ? <StatusBadge label="Unplanned" tone="warning" /> : null}
            {request.above_estimate ? <StatusBadge label="Above estimate" tone="danger" /> : null}
            {request.priority === "urgent" || request.priority === "high" ? (
              <StatusBadge label={PRIORITY_LABELS[request.priority]} tone="danger" />
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">
            {embedded ? "Requested by" : <>Needed by {formatDate(request.needed_by)} · requested by</>} {requesterLabel(request, (id) => personName(people, id))} {formatDateTime(request.created_at)} ·
            purchaser {personName(people, request.purchaser_id)}
            {projectName ? (
              <> · <Link className="underline" href={`/projects/${request.project_id}?tab=purchases`}>{projectName}</Link></>
            ) : null}
          </p>
        </div>
        {embedded ? null : <StatusBadge label={status.label} tone={status.tone} />}
      </div>

      {embedded ? (request.status === "approved" && q.balance > 0 ? <p className="text-sm text-muted-foreground">Still to order: <span className="font-medium text-foreground tabular-nums">{formatQuantity(q.balance)} {request.unit}</span></p> : null) : (
      <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <div><dt className="text-xs text-muted-foreground">Approved / requested</dt><dd className="tabular-nums">{formatQuantity(q.approved)} {request.unit}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Ordered</dt><dd className="tabular-nums">{formatQuantity(q.ordered)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Received</dt><dd className="tabular-nums">{formatQuantity(q.received)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Open balance</dt><dd className="tabular-nums">{request.status === "approved" ? formatQuantity(q.balance) : "—"}</dd></div>
      </dl>
      )}

      {request.above_estimate_reason ? <p className="text-sm text-danger">Above estimate: {request.above_estimate_reason}</p> : null}
      {request.notes ? <p className="text-sm">{request.notes}</p> : null}
      {request.source === "site" ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <a href={`tel:${request.requester_phone}`} className="text-primary underline underline-offset-4">Call {request.requester_name} · {request.requester_phone}</a>
          <RequestPhotosButton requestId={request.id} count={request.photo_count} />
        </div>
      ) : null}
      {request.status === "returned" && request.return_reason ? <p className="text-sm text-danger">Returned: {request.return_reason}</p> : null}
      {request.close_reason ? <p className="text-sm text-muted-foreground">Closed: {request.close_reason}</p> : null}
      {request.cancel_reason ? <p className="text-sm text-muted-foreground">Cancelled: {request.cancel_reason}</p> : null}

      {request.orders.length ? (
        <div className="grid gap-2">
          {request.orders.map((order) => <OrderRow key={order.id} order={order} request={request} viewer={viewer} dense={embedded} />)}
        </div>
      ) : null}

      <RequestActions
        request={request}
        viewer={viewer}
        purchasers={people.filter((person) => person.role === "purchaser")}
        plannedLines={plannedLines}
      />
    </article>
  );
}
