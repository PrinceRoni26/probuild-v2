import { formatDate } from "@/lib/dates";
import { buildMaterialPlan } from "@/features/purchasing/utils/materialPlan";
import type { BoqItemWithLines, RequestWithOrders } from "@/types/app";
import { STAGES, type PublicPlanLine, type SiteSnapshot, type SnapshotRequest, type TrackerItem } from "@/features/site-requests/types";

/** Quantities in hundredths to avoid float drift. */
const h = (value: number | string | null | undefined) => Math.round(Number(value ?? 0) * 100);

/**
 * The snapshot carries only the fields the plan maths reads (ids, quantities,
 * statuses, deliveries). Prices are absent on purpose, so unit_cost is null.
 */
function asPlanInputs(snapshot: SiteSnapshot) {
  const boq = snapshot.boq.map((item) => ({
    ...item,
    lines: item.lines.map((line) => ({ ...line, unit_cost: null })),
  })) as unknown as BoqItemWithLines[];
  const requests = snapshot.requests as unknown as RequestWithOrders[];
  return { boq, requests };
}

export function trackerStage(request: SnapshotRequest): Pick<TrackerItem, "step" | "state" | "label" | "tone" | "delivered" | "lastDelivery" | "reason"> {
  const live = request.orders.filter((order) => order.status !== "cancelled");
  const deliveries = live.flatMap((order) => order.deliveries);
  const delivered = deliveries.reduce((sum, d) => sum + h(d.quantity), 0) / 100;
  const lastDelivery = deliveries.map((d) => d.delivery_date).sort().at(-1) ?? null;
  const base = { delivered, lastDelivery, reason: null as string | null };
  const reached = live.some((o) => o.status === "paid" || o.status === "received") ? (delivered > 0 ? 4 : 3) : live.length ? 2 : 1;

  switch (request.status) {
    case "cancelled":
      return { ...base, step: 0, state: "cancelled", label: "Cancelled", tone: "muted", reason: request.cancel_reason };
    case "returned":
      return request.return_reason
        ? { ...base, step: 0, state: "returned", label: "Returned by CEO — fix it", tone: "danger", reason: request.return_reason }
        : { ...base, step: 0, state: "returned", label: "Withdrawn — edit to resend", tone: "neutral" };
    case "submitted":
      return { ...base, step: 0, state: "active", label: "With CEO", tone: "warning" };
    case "completed":
      return { ...base, step: 4, state: "done", label: "Delivered", tone: "success" };
    case "closed":
      return { ...base, step: reached, state: "closed", label: delivered > 0 ? "Closed — rest not needed" : "Closed", tone: "neutral", reason: request.close_reason };
    case "approved": {
      if (reached === 4) return { ...base, step: 4, state: "active", label: "Part delivered", tone: "info" };
      if (reached === 3) return { ...base, step: 3, state: "active", label: "Paid — waiting for delivery", tone: "info" };
      if (reached === 2) {
        const priceWithCeo = live.some((o) => o.status === "price_pending");
        return { ...base, step: 2, state: "active", label: priceWithCeo ? "Ordered — price with CEO" : "Ordered", tone: "info" };
      }
      return { ...base, step: 1, state: "active", label: "Approved — purchaser ordering", tone: "info" };
    }
  }
}

export function buildTracker(snapshot: SiteSnapshot): TrackerItem[] {
  return snapshot.requests.map((request) => {
    const stage = trackerStage(request);
    const site = request.source === "site";
    const hasOrders = request.orders.some((order) => order.status !== "cancelled");
    return {
      id: request.id, version: request.version, requestNo: request.request_no,
      itemName: request.item_name, unit: request.unit, quantity: Number(request.quantity),
      neededBy: request.needed_by, priority: request.priority, notes: request.notes, source: request.source,
      by: request.requested_by_name ?? "Engineer", createdAt: request.created_at,
      aboveReason: request.above_estimate_reason,
      canEdit: site && request.status === "returned",
      canCancel: site && !hasOrders && (request.status === "submitted" || request.status === "returned"),
      ...stage,
    };
  });
}

export function buildPublicPlan(snapshot: SiteSnapshot, today: string): PublicPlanLine[] {
  const { boq, requests } = asPlanInputs(snapshot);
  const tracker = new Map(snapshot.requests.map((request) => [request.id, trackerStage(request)]));
  return buildMaterialPlan(boq, requests, today).map((line) => {
    const lineId = line.plannedLine?.id ?? null;
    const own = snapshot.requests.filter((request) => (lineId ? request.estimate_item_id === lineId : request.id === line.key));
    const open = own
      .filter((request) => ["submitted", "returned", "approved"].includes(request.status))
      .filter((request) => tracker.get(request.id)!.step < 4 || request.status !== "approved")
      .map((request) => ({
        requestNo: request.request_no, by: request.requested_by_name ?? "Engineer",
        quantity: Number(request.quantity), unit: request.unit,
        date: formatDate(request.created_at.slice(0, 10)), stage: tracker.get(request.id)!.label,
      }));
    return {
      key: line.key, group: line.group, name: line.name, unit: line.unit,
      planned: line.planned, requested: line.requested, received: line.received, left: line.left,
      status: line.status.label === "Returned — fix it" ? { label: "Returned by CEO", tone: "danger" } : line.status,
      lineId, open,
    };
  });
}

export { STAGES };
