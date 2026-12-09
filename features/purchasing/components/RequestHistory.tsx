"use client";

import { Fragment, useState } from "react";
import { ChevronDown } from "lucide-react";
import { ListPagination, ListToolbar, NoMatches, useListView } from "@/components/app/ListControls";
import { StatusBadge } from "@/components/app/StatusBadge";
import { formatDate } from "@/lib/dates";
import { formatPeso, formatQuantity, toCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import { personName } from "@/features/projects/utils/people";
import { RequestCard } from "@/features/purchasing/components/RequestCard";
import { PRIORITY_LABELS, REQUEST_STATUS, requesterLabel, requestQuantities, requestStatusMeta, type PurchaseViewer } from "@/features/purchasing/utils/purchaseStatus";
import type { PlannedLineOption } from "@/features/purchasing/components/PurchaseRequestDialog";
import type { PersonOption, RequestWithOrders } from "@/types/app";

type Shared = { viewer: PurchaseViewer; people: PersonOption[]; plannedLines: PlannedLineOption[] };

/** The numbers one row shows, worked out once. */
function rowFacts(request: RequestWithOrders, people: PersonOption[]) {
  const q = requestQuantities(request);
  const live = request.orders.filter((order) => order.status !== "cancelled");
  return {
    q, status: requestStatusMeta(request),
    valueCents: live.reduce((sum, order) => sum + toCents(order.total_price), 0),
    suppliers: [...new Set(live.map((order) => order.supplier_name))].join(", "),
    orders: live.length,
    receivedPct: Math.min(100, Math.round((q.received / (q.approved || 1)) * 100)),
    requester: requesterLabel(request, (id) => personName(people, id)),
  };
}

const TH = "px-3 py-2.5 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase";
const TD = "px-3 py-3 align-middle";

/**
 * Every request on a project (D-120, D-121). Laptop: a table with one row per request — number,
 * item, requested, needed by, supplier, received, ordered value, status. Phone: one short card
 * per request. Tap a row to open its full card underneath. Search, status filter, 10 a page (D-089).
 */
export function RequestHistory({ purchases, viewer, people, plannedLines }: { purchases: RequestWithOrders[] } & Shared) {
  const [openId, setOpenId] = useState<string | null>(null);
  const toggle = (id: string) => setOpenId((current) => (current === id ? null : id));
  const view = useListView(purchases, {
    search: (request) => [request.item_name, `#${request.request_no}`, ...request.orders.map((order) => order.supplier_name)].join(" "),
    filters: { status: { label: "Status", allLabel: "All statuses", value: (request) => request.status,
      labels: Object.fromEntries(Object.entries(REQUEST_STATUS).map(([key, meta]) => [key, meta.label])), order: Object.keys(REQUEST_STATUS) } },
    pageSize: 10,
  });
  const rows = view.pages.pageItems;
  const shared = { viewer, people, plannedLines };

  return (
    <div className="grid gap-3" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
      <ListToolbar view={view} placeholder="Item, #request or supplier" />
      {view.visible.length === 0 ? <NoMatches view={view} /> : (
        <>
          <div className="overflow-hidden rounded-lg border max-sm:hidden" style={{ contain: "inline-size" }}>
            <table className="w-full table-fixed border-collapse text-sm">
              <colgroup>
                <col className="w-16" /><col /><col className="hidden w-36 xl:table-column" /><col className="hidden w-28 xl:table-column" />
                <col className="hidden w-40 xl:table-column" /><col className="w-36" /><col className="w-32" /><col className="w-36" /><col className="w-10" />
              </colgroup>
              <thead className="border-b bg-muted/60">
                <tr>
                  <th scope="col" className={TH}>#</th>
                  <th scope="col" className={TH}>Item</th>
                  <th scope="col" className={cn(TH, "hidden xl:table-cell")}>Requested</th>
                  <th scope="col" className={cn(TH, "hidden xl:table-cell")}>Needed by</th>
                  <th scope="col" className={cn(TH, "hidden xl:table-cell")}>Supplier</th>
                  <th scope="col" className={TH}>Received</th>
                  <th scope="col" className={cn(TH, "text-right")}>Ordered</th>
                  <th scope="col" className={TH}>Status</th>
                  <th scope="col" className={TH}><span className="sr-only">Details</span></th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((request) => <TableRow key={request.id} request={request} open={openId === request.id} onToggle={() => toggle(request.id)} {...shared} />)}
              </tbody>
            </table>
          </div>
          <ul className="grid gap-2 sm:hidden">
            {rows.map((request) => <PhoneRow key={request.id} request={request} open={openId === request.id} onToggle={() => toggle(request.id)} {...shared} />)}
          </ul>
        </>
      )}
      <ListPagination view={view} label="requests" />
    </div>
  );
}

function Flags({ request }: { request: RequestWithOrders }) {
  return (
    <>
      {!request.estimate_item_id ? <StatusBadge label="Unplanned" tone="warning" /> : null}
      {request.above_estimate ? <StatusBadge label="Above estimate" tone="danger" /> : null}
      {request.priority === "urgent" || request.priority === "high" ? <StatusBadge label={PRIORITY_LABELS[request.priority]} tone="danger" /> : null}
    </>
  );
}

function ReceivedBar({ received, approved, unit, pct }: { received: number; approved: number; unit: string; pct: number }) {
  return (
    <div className="grid gap-1">
      <span className="text-xs tabular-nums"><span className="font-semibold text-foreground">{formatQuantity(received)}</span><span className="text-muted-foreground"> / {formatQuantity(approved)} {unit}</span></span>
      <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted"><span className={cn("block h-full rounded-full", pct >= 100 ? "bg-success" : "bg-primary")} style={{ width: `${pct}%` }} /></span>
    </div>
  );
}

function TableRow({ request, open, onToggle, ...shared }: { request: RequestWithOrders; open: boolean; onToggle: () => void } & Shared) {
  const f = rowFacts(request, shared.people);
  const panelId = `request-${request.id}`;
  return (
    <Fragment>
      <tr onClick={onToggle} className={cn("cursor-pointer hover:bg-muted/40", open && "bg-muted/40")}>
        <td className={cn(TD, "text-muted-foreground tabular-nums")}>#{request.request_no}</td>
        <td className={TD}>
          <button type="button" onClick={(event) => { event.stopPropagation(); onToggle(); }} aria-expanded={open} aria-controls={panelId}
            className="line-clamp-2 text-left font-medium hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            {request.item_name}
          </button>
          <span className="block truncate text-xs text-muted-foreground xl:hidden">
            Needed by {formatDate(request.needed_by)}{f.suppliers ? ` · ${f.suppliers}` : ""}
          </span>
          <div className="mt-1 flex flex-wrap gap-1 empty:hidden"><Flags request={request} /></div>
        </td>
        <td className={cn(TD, "hidden xl:table-cell")}>
          <span className="block truncate">{f.requester}</span>
          <span className="block text-xs text-muted-foreground tabular-nums">{formatDate(request.created_at)}</span>
        </td>
        <td className={cn(TD, "hidden tabular-nums xl:table-cell")}>{formatDate(request.needed_by)}</td>
        <td className={cn(TD, "hidden xl:table-cell")}>
          {f.suppliers ? <span className="block truncate">{f.suppliers}</span> : <span className="text-muted-foreground">No order yet</span>}
          {f.orders > 1 ? <span className="block text-xs text-muted-foreground">{f.orders} orders</span> : null}
        </td>
        <td className={TD}><ReceivedBar received={f.q.received} approved={f.q.approved} unit={request.unit} pct={f.receivedPct} /></td>
        <td className={cn(TD, "text-right tabular-nums")}>{f.valueCents ? formatPeso(f.valueCents) : <span className="text-muted-foreground">—</span>}</td>
        <td className={TD}><StatusBadge label={f.status.label} tone={f.status.tone} /></td>
        <td className={cn(TD, "text-right")}><ChevronDown aria-hidden className={cn("ml-auto size-4 text-muted-foreground transition-transform", open && "rotate-180")} /></td>
      </tr>
      {open ? (
        <tr className="bg-muted/20">
          <td id={panelId} colSpan={9} className="px-4 pt-2 pb-4"><RequestCard request={request} embedded {...shared} /></td>
        </tr>
      ) : null}
    </Fragment>
  );
}

function PhoneRow({ request, open, onToggle, ...shared }: { request: RequestWithOrders; open: boolean; onToggle: () => void } & Shared) {
  const f = rowFacts(request, shared.people);
  const panelId = `request-m-${request.id}`;
  return (
    <li className="overflow-hidden rounded-lg border bg-card">
      <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={panelId}
        className="grid w-full gap-2 px-3 py-3 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0">
            <span className="block truncate font-medium"><span className="mr-1.5 text-xs font-normal text-muted-foreground">#{request.request_no}</span>{request.item_name}</span>
            <span className="block truncate text-xs text-muted-foreground">Needed by {formatDate(request.needed_by)}{f.suppliers ? ` · ${f.suppliers}` : ""}</span>
          </span>
          <StatusBadge label={f.status.label} tone={f.status.tone} />
        </span>
        <span className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
          <ReceivedBar received={f.q.received} approved={f.q.approved} unit={request.unit} pct={f.receivedPct} />
          <span className="text-sm font-medium tabular-nums">{f.valueCents ? formatPeso(f.valueCents) : <span className="text-xs font-normal text-muted-foreground">No order yet</span>}</span>
        </span>
      </button>
      {open ? <div id={panelId} className="border-t bg-muted/20 px-3 pt-2 pb-3"><RequestCard request={request} embedded {...shared} /></div> : null}
    </li>
  );
}
