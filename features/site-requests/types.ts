import type { BadgeTone } from "@/components/app/StatusBadge";
import type { CostCategory, PurchaseOrderStatus, PurchasePriority, PurchaseRequestStatus } from "@/types/app";

/** Shape returned by the public_site_snapshot RPC: quantities and stages only, no prices. */
export type SnapshotLine = { id: string; description: string; unit: string; quantity: number; category: CostCategory };
export type SnapshotBoq = { item_no: string; scope: string; lines: SnapshotLine[] };
export type SnapshotOrder = {
  id: string; status: PurchaseOrderStatus; quantity: number; created_at: string;
  ceo_approved_at: string | null; issued_at: string | null;
  deliveries: { quantity: number; delivery_date: string }[];
};
export type SnapshotRequest = {
  id: string; version: number; request_no: number; estimate_item_id: string | null;
  item_name: string; unit: string; quantity: number; needed_by: string; priority: PurchasePriority; notes: string | null;
  status: PurchaseRequestStatus; source: "engineer" | "site"; above_estimate: boolean; above_estimate_reason: string | null;
  requested_by_name: string | null; created_at: string; reviewed_at: string | null;
  return_reason: string | null; cancel_reason: string | null; close_reason: string | null;
  orders: SnapshotOrder[];
};
export type SiteSnapshot = { project: { id: string; name: string }; boq: SnapshotBoq[]; requests: SnapshotRequest[] };

export type PublicProject = { id: string; name: string };

/** Five plain statuses for foremen, each with its own color and label (never color alone). */
export type TagKey = "fix" | "waiting" | "buying" | "done" | "stopped" | "todo";
export type Tag = { key: TagKey; label: string; tone: BadgeTone };

export type OpenRequestNote = { requestNo: number; by: string; quantity: number; unit: string; tag: Tag };

export type PublicPlanLine = {
  key: string;
  name: string;
  unit: string;
  planned: number | null;
  requested: number;
  received: number;
  /** Still left on the plan; null for items outside the estimate. */
  left: number | null;
  tag: Tag;
  /** Estimate line id; null for items outside the estimate. */
  lineId: string | null;
  open: OpenRequestNote[];
};

/** Everything planned has arrived: no Request button, only "Need more?" (above the plan). */
export const isFullyDelivered = (line: PublicPlanLine) => line.planned !== null && line.planned > 0 && line.received >= line.planned;

export type Suggestion = { name: string; unit: string };

/** Foremen see no payments (D-044): "On the way" means the supplier has the order (PO or payment). */
export const STAGES = ["With CEO", "Approved", "Ordered", "On the way", "Delivered"] as const;

export type TrackerItem = {
  id: string;
  version: number;
  requestNo: number;
  itemName: string;
  unit: string;
  quantity: number;
  neededBy: string;
  priority: PurchasePriority;
  notes: string | null;
  source: "engineer" | "site";
  by: string;
  createdAt: string;
  /** Index into STAGES reached so far. */
  step: number;
  state: "active" | "returned" | "cancelled" | "closed" | "done";
  label: string;
  tone: BadgeTone;
  delivered: number;
  lastDelivery: string | null;
  reason: string | null;
  aboveReason: string | null;
  canEdit: boolean;
  canCancel: boolean;
};
