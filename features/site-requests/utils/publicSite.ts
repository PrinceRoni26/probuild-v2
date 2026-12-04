import { buildMaterialPlan } from "@/features/purchasing/utils/materialPlan";
import type { BoqItemWithLines, RequestWithOrders } from "@/types/app";
import type { PublicPlanLine, SiteSnapshot, SnapshotRequest, Tag, TagKey, TrackerItem } from "@/features/site-requests/types";

/** Quantities in hundredths to avoid float drift. */
const h = (value: number | string | null | undefined) => Math.round(Number(value ?? 0) * 100);

export const TAGS: Record<TagKey, Tag> = {
  fix: { key: "fix", label: "Needs fix", tone: "danger" },
  waiting: { key: "waiting", label: "Waiting for CEO", tone: "warning" },
  buying: { key: "buying", label: "Requested", tone: "info" },
  done: { key: "done", label: "Delivered", tone: "success" },
  stopped: { key: "stopped", label: "Cancelled", tone: "muted" },
  todo: { key: "todo", label: "Not requested", tone: "neutral" },
};

/** Order used when one plan line has several requests: the most urgent wins. */
const PRIORITY: TagKey[] = ["fix", "waiting", "buying", "done", "stopped", "todo"];

export function deliveredQty(request: SnapshotRequest) {
  return request.orders.filter((o) => o.status !== "cancelled").flatMap((o) => o.deliveries)
    .reduce((sum, d) => sum + h(d.quantity), 0) / 100;
}

export function requestTag(request: SnapshotRequest): Tag {
  switch (request.status) {
    case "returned": return TAGS.fix;
    case "submitted": return TAGS.waiting;
    case "approved": return TAGS.buying;
    case "completed": return TAGS.done;
    case "closed": return deliveredQty(request) > 0 ? TAGS.done : { ...TAGS.stopped, label: "Closed" };
    case "cancelled": return TAGS.stopped;
  }
}

/** Detailed stage for the Status tab (timeline). */
export function trackerStage(request: SnapshotRequest): Pick<TrackerItem, "step" | "state" | "label" | "tone" | "delivered" | "lastDelivery" | "reason"> {
  const live = request.orders.filter((order) => order.status !== "cancelled");
  const deliveries = live.flatMap((order) => order.deliveries);
  const delivered = deliveredQty(request);
  const lastDelivery = deliveries.map((d) => d.delivery_date).sort().at(-1) ?? null;
  const base = { delivered, lastDelivery, reason: null as string | null };
  const reached = live.some((o) => o.status === "issued" || o.status === "settled") ? (delivered > 0 ? 4 : 3) : live.length ? 2 : 1;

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
      if (reached === 3) return { ...base, step: 3, state: "active", label: "Ordered — waiting for delivery", tone: "info" };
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
      ...trackerStage(request),
    };
  });
}

/**
 * The snapshot carries only the fields the plan maths reads (ids, quantities, statuses,
 * deliveries). Prices are absent on purpose, so unit_cost is null.
 */
export function buildPublicPlan(snapshot: SiteSnapshot, today: string): PublicPlanLine[] {
  const boq = snapshot.boq.map((item) => ({ ...item, lines: item.lines.map((line) => ({ ...line, unit_cost: null })) })) as unknown as BoqItemWithLines[];
  const plan = buildMaterialPlan(boq, snapshot.requests as unknown as RequestWithOrders[], today);

  // Materials shows the plan only. Past outside-the-plan extras live in the Status tracker,
  // and their names still come up in search (D-040).
  return plan.filter((line) => line.plannedLine).map((line) => {
    const lineId = line.plannedLine?.id ?? null;
    const own = snapshot.requests.filter((r) => (lineId ? r.estimate_item_id === lineId : r.id === line.key));
    const tags = own.map(requestTag);
    const open = own.filter((r) => ["submitted", "returned", "approved"].includes(r.status)).map((r) => ({
      requestNo: r.request_no, by: r.requested_by_name ?? "Engineer", quantity: Number(r.quantity), unit: r.unit, tag: requestTag(r),
    }));
    let tag = PRIORITY.map((key) => tags.find((t) => t.key === key)).find((t) => t && t.key !== "stopped") ?? TAGS.todo;
    if (tag.key === "done" && line.planned !== null && line.received < line.planned) tag = { ...TAGS.done, label: "Partly delivered" };
    return { key: line.key, name: line.name, unit: line.unit, planned: line.planned, requested: line.requested, received: line.received, left: line.left, tag, lineId, open };
  });
}
