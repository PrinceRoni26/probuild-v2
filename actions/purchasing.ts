"use server";

import { randomUUID } from "crypto";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createDownloadUrl, removePrivateFile, safeFileName, uploadPrivateFile } from "@/lib/supabase/storage";
import { runAction, throwIfRpcError, UserError } from "@/lib/actionResult";
import {
  decision, id, isoDate, optionalText, pesoAmount, quantity, requiredText, sqlNull, version,
} from "@/lib/validation";

const PRIORITIES = ["low", "medium", "high", "urgent"] as const;
const RECEIPT_TYPES = new Set(["application/pdf", "image/png", "image/jpeg"]);
const MAX_RECEIPT_BYTES = 10 * 1024 * 1024;

async function call(fn: Parameters<Awaited<ReturnType<typeof createClient>>["rpc"]>[0], args: object) {
  const supabase = await createClient();
  // Args are validated by zod in each action; the RPC re-checks everything.
  const { data, error } = await supabase.rpc(fn, args as never);
  throwIfRpcError(error);
  return data;
}

// Requests (site engineer, CEO) -----------------------------------------------------------

const requestFields = z.object({
  itemName: z.string().trim().max(200).optional(),
  unit: z.string().trim().max(40).optional(),
  quantity: quantity("Quantity"),
  neededBy: isoDate("Needed-by date"),
  priority: z.enum(PRIORITIES, { message: "Choose a priority." }),
  purchaserId: z.uuid({ message: "Choose the purchaser." }),
  notes: optionalText("Notes", 1000),
  aboveReason: optionalText("Reason for going above the estimate", 1000),
});

const createSchema = requestFields.extend({ projectId: id, estimateItemId: z.uuid().nullable() });
export type PurchaseRequestInput = z.input<typeof createSchema>;

export async function createPurchaseRequestAction(input: PurchaseRequestInput) {
  return runAction(["engineer"], async () => {
    const value = createSchema.parse(input);
    if (!value.estimateItemId && (!value.itemName || !value.unit)) {
      throw new UserError("Enter the item name and unit for an unplanned purchase.");
    }
    await call("create_purchase_request", {
      p_project_id: value.projectId,
      p_estimate_item_id: sqlNull(value.estimateItemId),
      p_item_name: value.itemName ?? "",
      p_unit: value.unit ?? "",
      p_quantity: value.quantity,
      p_needed_by: value.neededBy,
      p_priority: value.priority,
      p_purchaser_id: value.purchaserId,
      p_notes: value.notes ?? "",
      p_above_reason: value.aboveReason ?? "",
    });
    return null;
  });
}

const resubmitSchema = requestFields.extend({ id, version });

export async function resubmitPurchaseRequestAction(input: z.input<typeof resubmitSchema>) {
  return runAction(["engineer"], async () => {
    const value = resubmitSchema.parse(input);
    await call("resubmit_purchase_request", {
      p_id: value.id,
      p_version: value.version,
      p_item_name: value.itemName ?? "",
      p_unit: value.unit ?? "",
      p_quantity: value.quantity,
      p_needed_by: value.neededBy,
      p_priority: value.priority,
      p_purchaser_id: value.purchaserId,
      p_notes: value.notes ?? "",
      p_above_reason: value.aboveReason ?? "",
    });
    return null;
  });
}

const reviewSchema = z.object({ id, version, decision, reason: optionalText("Reason", 1000) });

/** CEO approval of a request (approval #1). */
export async function reviewPurchaseRequestAction(input: z.input<typeof reviewSchema>) {
  return runAction(["ceo"], async () => {
    const value = reviewSchema.parse(input);
    await call("review_purchase_request", {
      p_id: value.id, p_version: value.version, p_decision: value.decision, p_reason: value.reason ?? "",
    });
    return null;
  });
}

/** CEO approval of an order's price/quantity (approval #2, only when the rules require it). */
export async function reviewPurchaseOrderAction(input: z.input<typeof reviewSchema>) {
  return runAction(["ceo"], async () => {
    const value = reviewSchema.parse(input);
    await call("review_purchase_order", {
      p_id: value.id, p_version: value.version, p_decision: value.decision, p_reason: value.reason ?? "",
    });
    return null;
  });
}

const targetSchema = z.object({ id, version });
const reasonSchema = z.object({ id, version, reason: requiredText("Reason", 1000) });

export async function cancelPurchaseRequestAction(input: z.input<typeof reasonSchema>) {
  return runAction(["ceo", "engineer"], async () => {
    const value = reasonSchema.parse(input);
    await call("cancel_purchase_request", { p_id: value.id, p_version: value.version, p_reason: value.reason });
    return null;
  });
}

/** Site engineer: pull a request back for editing before the CEO reviews it. */
export async function withdrawPurchaseRequestAction(input: z.input<typeof targetSchema>) {
  return runAction(["engineer"], async () => {
    const value = targetSchema.parse(input);
    await call("withdraw_purchase_request", { p_id: value.id, p_version: value.version });
    return null;
  });
}

/** Site engineer: the remaining balance is not needed. */
export async function closePurchaseRequestAction(input: z.input<typeof reasonSchema>) {
  return runAction(["engineer"], async () => {
    const value = reasonSchema.parse(input);
    await call("close_purchase_request", { p_id: value.id, p_version: value.version, p_reason: value.reason });
    return null;
  });
}

// Orders (purchaser) -----------------------------------------------------------------------

const orderFields = z.object({
  quantity: quantity("Quantity"),
  supplierName: requiredText("Supplier", 200),
  quotationRef: requiredText("Quotation reference", 100),
  unitPrice: pesoAmount("Unit price"),
  notes: optionalText("Notes", 1000),
});

const createOrderSchema = orderFields.extend({ requestId: id });
const reviseOrderSchema = orderFields.extend({ id, version });
export type OrderInput = z.input<typeof orderFields>;

export async function createPurchaseOrderAction(input: z.input<typeof createOrderSchema>) {
  return runAction(["purchaser"], async () => {
    const value = createOrderSchema.parse(input);
    await call("create_purchase_order", {
      p_request_id: value.requestId,
      p_quantity: value.quantity,
      p_supplier_name: value.supplierName,
      p_quotation_ref: value.quotationRef,
      p_unit_price: value.unitPrice,
      p_notes: value.notes ?? "",
    });
    return null;
  });
}

export async function revisePurchaseOrderAction(input: z.input<typeof reviseOrderSchema>) {
  return runAction(["purchaser"], async () => {
    const value = reviseOrderSchema.parse(input);
    await call("revise_purchase_order", {
      p_id: value.id,
      p_version: value.version,
      p_quantity: value.quantity,
      p_supplier_name: value.supplierName,
      p_quotation_ref: value.quotationRef,
      p_unit_price: value.unitPrice,
      p_notes: value.notes ?? "",
    });
    return null;
  });
}

export async function cancelPurchaseOrderAction(input: z.input<typeof reasonSchema>) {
  return runAction(["ceo", "purchaser"], async () => {
    const value = reasonSchema.parse(input);
    await call("cancel_purchase_order", { p_id: value.id, p_version: value.version, p_reason: value.reason });
    return null;
  });
}

/** Purchaser records payment with the receipt file (multipart form). */
export async function recordOrderPaymentAction(formData: FormData) {
  return runAction(["purchaser"], async () => {
    const value = z
      .object({ id, version: z.coerce.number().int().positive(), paymentRef: optionalText("Payment reference", 100) })
      .parse({ id: formData.get("id"), version: formData.get("version"), paymentRef: formData.get("paymentRef") || undefined });
    const file = formData.get("receipt");
    if (!(file instanceof File) || file.size === 0) throw new UserError("Attach the receipt or invoice.");
    if (file.size > MAX_RECEIPT_BYTES) throw new UserError("Receipt files must be 10 MB or smaller.");
    if (!RECEIPT_TYPES.has(file.type)) throw new UserError("Upload the receipt as PDF, PNG, or JPEG.");

    const supabase = await createClient();
    const { data: order } = await supabase.from("purchase_orders").select("id, project_id").eq("id", value.id).maybeSingle();
    if (!order) throw new UserError("Order not found.");

    const path = `${order.project_id}/${order.id}/${randomUUID()}-${safeFileName(file.name)}`;
    await uploadPrivateFile("purchase-receipts", path, file);
    const { error } = await supabase.rpc("record_order_payment", {
      p_id: value.id,
      p_version: value.version,
      p_payment_ref: value.paymentRef ?? "",
      p_receipt_path: path,
      p_receipt_file_name: file.name.slice(0, 255),
      p_receipt_mime_type: file.type,
    });
    if (error) await removePrivateFile("purchase-receipts", path);
    throwIfRpcError(error);
    return null;
  });
}

// Deliveries (site engineer) -----------------------------------------------------------------

const deliverySchema = z.object({
  orderId: id,
  orderVersion: version,
  deliveryDate: isoDate("Delivery date"),
  quantity: quantity("Quantity received"),
  condition: z.enum(["good", "partly_damaged", "damaged"], { message: "Choose the condition." }),
  notes: optionalText("Notes", 1000),
});

export async function recordDeliveryAction(input: z.input<typeof deliverySchema>) {
  return runAction(["engineer"], async () => {
    const value = deliverySchema.parse(input);
    await call("record_delivery", {
      p_order_id: value.orderId,
      p_order_version: value.orderVersion,
      p_delivery_date: value.deliveryDate,
      p_quantity: value.quantity,
      p_condition: value.condition,
      p_notes: value.notes ?? "",
    });
    return null;
  });
}

export async function closeOrderShortAction(input: z.input<typeof reasonSchema>) {
  return runAction(["engineer"], async () => {
    const value = reasonSchema.parse(input);
    await call("close_order_short", { p_id: value.id, p_version: value.version, p_reason: value.reason });
    return null;
  });
}

/** Signed download link for an order receipt. The RLS-filtered read decides access. */
export async function getReceiptUrlAction(orderId: string) {
  return runAction(["ceo", "engineer", "purchaser"], async () => {
    const supabase = await createClient();
    const { data } = await supabase
      .from("purchase_orders")
      .select("receipt_path, receipt_file_name")
      .eq("id", id.parse(orderId))
      .maybeSingle();
    if (!data?.receipt_path) throw new UserError("Receipt not found.");
    return createDownloadUrl("purchase-receipts", data.receipt_path, data.receipt_file_name ?? "receipt");
  });
}
