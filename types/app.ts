import type { Database } from "@/types/database";

type Tables = Database["public"]["Tables"];
type Enums = Database["public"]["Enums"];

export type ProjectRow = Tables["projects"]["Row"];
export type EstimateRow = Tables["estimates"]["Row"];
export type EstimateBoqItemRow = Tables["estimate_boq_items"]["Row"];
export type EstimateItemRow = Tables["estimate_items"]["Row"];
export type EstimateFileRow = Tables["estimate_files"]["Row"];
export type CatalogItemRow = Tables["cost_catalog_items"]["Row"];
export type PurchaseRequestRow = Tables["purchase_requests"]["Row"];
export type PurchaseOrderRow = Tables["purchase_orders"]["Row"];
export type PurchaseDeliveryRow = Tables["purchase_deliveries"]["Row"];
export type ProgressUpdateRow = Tables["progress_updates"]["Row"];
export type ProjectDocumentRow = Tables["project_documents"]["Row"];
export type ProfileRow = Tables["profiles"]["Row"];

export type ProjectStatus = Enums["project_status"];
export type EstimateStatus = Enums["estimate_status"];
export type PurchaseRequestStatus = Enums["purchase_request_status"];
export type PurchaseOrderStatus = Enums["purchase_order_status"];
export type PurchasePriority = Enums["purchase_priority"];
export type DeliveryCondition = Enums["delivery_condition"];
export type CostCategory = Enums["cost_category"];
export type DocumentCategory = Enums["document_category"];
export type EstimateFileKind = Enums["estimate_file_kind"];
export type VatMode = Enums["vat_mode"];

/** Small profile used for names in lists and pickers. */
export type PersonOption = { id: string; full_name: string; role: Enums["app_role"] };

/** An order with its deliveries. */
export type OrderWithDeliveries = PurchaseOrderRow & { deliveries: PurchaseDeliveryRow[] };

/** A purchase request with its orders (each with deliveries). */
export type RequestWithOrders = PurchaseRequestRow & { orders: OrderWithDeliveries[] };

/** A BOQ item with its detailed lines. */
export type BoqItemWithLines = EstimateBoqItemRow & { lines: EstimateItemRow[] };
