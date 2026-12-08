"use client";

import { ListPagination, ListToolbar, NoMatches, useListView } from "@/components/app/ListControls";
import { RequestCard } from "@/features/purchasing/components/RequestCard";
import { REQUEST_STATUS, type PurchaseViewer } from "@/features/purchasing/utils/purchaseStatus";
import type { PlannedLineOption } from "@/features/purchasing/components/PurchaseRequestDialog";
import type { PersonOption, RequestWithOrders } from "@/types/app";

/** Every request on a project with search, status filter and 5 cards a page (D-089). */
export function RequestHistory({ purchases, viewer, people, plannedLines }: {
  purchases: RequestWithOrders[]; viewer: PurchaseViewer; people: PersonOption[]; plannedLines: PlannedLineOption[];
}) {
  const view = useListView(purchases, {
    search: (request) => [request.item_name, `#${request.request_no}`, ...request.orders.map((order) => order.supplier_name)].join(" "),
    filters: { status: { label: "Status", allLabel: "All statuses", value: (request) => request.status,
      labels: Object.fromEntries(Object.entries(REQUEST_STATUS).map(([key, meta]) => [key, meta.label])), order: Object.keys(REQUEST_STATUS) } },
    pageSize: 5,
  });
  return (
    <div className="grid gap-3">
      <ListToolbar view={view} placeholder="Item, #request or supplier" />
      {view.visible.length === 0 ? <NoMatches view={view} /> : view.pages.pageItems.map((request) => (
        <RequestCard key={request.id} request={request} viewer={viewer} people={people} plannedLines={plannedLines} />
      ))}
      <ListPagination view={view} label="requests" />
    </div>
  );
}
