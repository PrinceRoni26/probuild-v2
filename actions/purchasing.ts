"use server";

import { SITE_ENGINEER_ROLES } from "@/lib/auth/routeAccess";
import { randomInt, randomUUID } from "crypto";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createDownloadUrl, removePrivateFile, safeFileName, uploadPrivateFile } from "@/lib/supabase/storage";
import { runAction, throwIfRpcError, UserError } from "@/lib/actionResult";
import { manilaToday } from "@/lib/dates";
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
  return runAction([...SITE_ENGINEER_ROLES], async () => {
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
  return runAction([...SITE_ENGINEER_ROLES], async () => {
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
  return runAction(["ceo", ...SITE_ENGINEER_ROLES], async () => {
    const value = reasonSchema.parse(input);
    await call("cancel_purchase_request", { p_id: value.id, p_version: value.version, p_reason: value.reason });
    return null;
  });
}

/** Site engineer: pull a request back for editing before the CEO reviews it. */
export async function withdrawPurchaseRequestAction(input: z.input<typeof targetSchema>) {
  return runAction([...SITE_ENGINEER_ROLES], async () => {
    const value = targetSchema.parse(input);
    await call("withdraw_purchase_request", { p_id: value.id, p_version: value.version });
    return null;
  });
}

/** Site engineer: the remaining balance is not needed. */
export async function closePurchaseRequestAction(input: z.input<typeof reasonSchema>) {
  return runAction([...SITE_ENGINEER_ROLES], async () => {
    const value = reasonSchema.parse(input);
    await call("close_purchase_request", { p_id: value.id, p_version: value.version, p_reason: value.reason });
    return null;
  });
}

// Orders (purchaser) -----------------------------------------------------------------------

const orderFields = z.object({
  quantity: quantity("Quantity"),
  supplierName: requiredText("Supplier", 200),
  unitPrice: pesoAmount("Unit price"),
  notes: optionalText("Notes", 1000),
});

const createOrderSchema = orderFields.extend({ requestId: id });
const reviseOrderSchema = orderFields.extend({ id, version });
export type OrderInput = z.input<typeof orderFields>;

/** Quote refs are assigned by the server (D-047): Q-YYYYMMDD-XXXX, Manila date + 4 random characters. */
const QUOTE_REF_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function newQuoteRef() {
  const suffix = Array.from({ length: 4 }, () => QUOTE_REF_CHARS[randomInt(QUOTE_REF_CHARS.length)]).join("");
  return `Q-${manilaToday().replaceAll("-", "")}-${suffix}`;
}

export async function createPurchaseOrderAction(input: z.input<typeof createOrderSchema>) {
  return runAction(["purchaser"], async () => {
    const value = createOrderSchema.parse(input);
    await call("create_purchase_order", {
      p_request_id: value.requestId,
      p_quantity: value.quantity,
      p_supplier_name: value.supplierName,
      p_quotation_ref: newQuoteRef(),
      p_unit_price: value.unitPrice,
      p_notes: value.notes ?? "",
    });
    return null;
  });
}

export async function revisePurchaseOrderAction(input: z.input<typeof reviseOrderSchema>) {
  return runAction(["purchaser"], async () => {
    const value = reviseOrderSchema.parse(input);
    // A revision keeps the order's existing quote ref (read through RLS, never from the client).
    const supabase = await createClient();
    const { data: current, error } = await supabase
      .from("purchase_orders").select("quotation_ref").eq("id", value.id).maybeSingle();
    throwIfRpcError(error);
    if (!current) throw new UserError("This order was not found. Reload and try again.");
    await call("revise_purchase_order", {
      p_id: value.id,
      p_version: value.version,
      p_quantity: value.quantity,
      p_supplier_name: value.supplierName,
      p_quotation_ref: current.quotation_ref || newQuoteRef(),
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

// PO and payments (D-044) ----------------------------------------------------------------------

/** Checks an uploaded PO/receipt file (same rules for both: PDF, PNG or JPEG up to 10 MB). */
function readDocumentFile(formData: FormData, label: string) {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) throw new UserError(`Attach the ${label}.`);
  if (file.size > MAX_RECEIPT_BYTES) throw new UserError("Files must be 10 MB or smaller.");
  if (!RECEIPT_TYPES.has(file.type)) throw new UserError(`Upload the ${label} as PDF, PNG, or JPEG.`);
  return file;
}

/** Uploads the file, calls the RPC, and removes the file again if the RPC refuses. */
async function withUploadedFile(
  orderId: string, file: File, rpc: (path: string) => PromiseLike<{ error: { message: string; code?: string } | null }>,
) {
  const supabase = await createClient();
  const { data: order } = await supabase.from("purchase_orders").select("id, project_id").eq("id", orderId).maybeSingle();
  if (!order) throw new UserError("Order not found.");
  const path = `${order.project_id}/${order.id}/${randomUUID()}-${safeFileName(file.name)}`;
  await uploadPrivateFile("purchase-receipts", path, file);
  const { error } = await rpc(path);
  if (error) await removePrivateFile("purchase-receipts", path);
  throwIfRpcError(error);
}

const formText = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
};

const poSchema = z
  .object({
    id,
    version: z.coerce.number().int().positive(),
    poNumber: requiredText("PO number", 60),
    poDate: isoDate("PO date"),
    paymentTerms: z.enum(["pay_before_delivery", "cash_on_delivery", "downpayment_credit", "credit"], {
      message: "Choose the payment terms on the PO.",
    }),
    creditDays: z.coerce.number().int().min(1, "Credit days must be 1 to 365.").max(365, "Credit days must be 1 to 365.").optional(),
    downpayment: pesoAmount("Downpayment").optional(),
    balanceDueDate: isoDate("Balance due date").optional(),
    replaceReason: optionalText("Reason for replacing the PO", 1000),
  })
  .superRefine((value, ctx) => {
    if (value.paymentTerms === "downpayment_credit" && value.downpayment === undefined) {
      ctx.addIssue({ code: "custom", message: "Enter the downpayment." });
    }
    if (value.paymentTerms === "credit" && value.creditDays === undefined) {
      ctx.addIssue({ code: "custom", message: "Enter the credit days." });
    }
    if ((value.paymentTerms === "downpayment_credit" || value.paymentTerms === "credit") && !value.balanceDueDate) {
      ctx.addIssue({ code: "custom", message: "Enter when the balance is due." });
    }
  });

/** Purchaser uploads the signed PO (an agreement, not a payment). Multipart form. */
export async function uploadOrderPoAction(formData: FormData) {
  return runAction(["purchaser"], async () => {
    const value = poSchema.parse({
      id: formData.get("id"),
      version: formData.get("version"),
      poNumber: formText(formData, "poNumber") ?? "",
      poDate: formText(formData, "poDate") ?? "",
      paymentTerms: formText(formData, "paymentTerms"),
      creditDays: formText(formData, "creditDays"),
      downpayment: formText(formData, "downpayment"),
      balanceDueDate: formText(formData, "balanceDueDate"),
      replaceReason: formText(formData, "replaceReason"),
    });
    const file = readDocumentFile(formData, "PO file");
    const supabase = await createClient();
    const credit = value.paymentTerms === "credit";
    const onCredit = credit || value.paymentTerms === "downpayment_credit";
    await withUploadedFile(value.id, file, (path) =>
      supabase.rpc("upload_order_po", {
        p_id: value.id,
        p_version: value.version,
        p_po_number: value.poNumber,
        p_po_date: value.poDate,
        p_payment_terms: value.paymentTerms,
        p_credit_days: sqlNull(credit ? value.creditDays : null),
        p_downpayment: sqlNull(value.paymentTerms === "downpayment_credit" ? value.downpayment : null),
        p_balance_due_date: sqlNull(onCredit ? value.balanceDueDate : null),
        p_file_path: path,
        p_file_name: file.name.slice(0, 255),
        p_mime_type: file.type,
        p_replace_reason: value.replaceReason ?? "",
      }),
    );
    // The order's new version, so a payment can be recorded right after in the same form (D-052).
    const { data: order } = await supabase.from("purchase_orders").select("version").eq("id", value.id).single();
    return { orderVersion: order?.version ?? null };
  });
}

const paymentSchema = z.object({
  id,
  version: z.coerce.number().int().positive(),
  amount: pesoAmount("Amount paid"),
  paidOn: isoDate("Date paid"),
  method: z.enum(["check", "bank_transfer", "cash"], { message: "Choose how it was paid." }),
  orNumber: requiredText("OR / invoice no.", 60),
  notes: optionalText("Notes", 1000),
});

/** Purchaser (own orders) or Accounting records one supplier payment with its receipt. Multipart form. */
export async function recordOrderPaymentAction(formData: FormData) {
  return runAction(["purchaser", "accounting"], async () => {
    const value = paymentSchema.parse({
      id: formData.get("id"),
      version: formData.get("version"),
      amount: formText(formData, "amount") ?? "",
      paidOn: formText(formData, "paidOn") ?? "",
      method: formText(formData, "method"),
      orNumber: formText(formData, "orNumber") ?? "",
      notes: formText(formData, "notes"),
    });
    const file = readDocumentFile(formData, "receipt or invoice");
    const supabase = await createClient();
    await withUploadedFile(value.id, file, (path) =>
      supabase.rpc("record_order_payment", {
        p_id: value.id,
        p_version: value.version,
        p_amount: value.amount,
        p_paid_on: value.paidOn,
        p_method: value.method,
        p_or_number: value.orNumber,
        p_receipt_path: path,
        p_receipt_file_name: file.name.slice(0, 255),
        p_receipt_mime_type: file.type,
        p_notes: value.notes ?? "",
      }),
    );
    return null;
  });
}

/** CEO voids a payment with a reason (D-046). It stays in history. */
export async function voidOrderPaymentAction(input: z.input<typeof reasonSchema>) {
  return runAction(["ceo"], async () => {
    const value = reasonSchema.parse(input);
    await call("void_order_payment", { p_payment_id: value.id, p_version: value.version, p_reason: value.reason });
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
  return runAction([...SITE_ENGINEER_ROLES], async () => {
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
  return runAction([...SITE_ENGINEER_ROLES], async () => {
    const value = reasonSchema.parse(input);
    await call("close_order_short", { p_id: value.id, p_version: value.version, p_reason: value.reason });
    return null;
  });
}

/**
 * Signed link for a PO file or payment receipt. The RLS-filtered read decides access:
 * engineers get nothing back, so they cannot open PO files or receipts (D-044).
 */
export async function getOrderDocumentUrlAction(input: { kind: "po" | "payment"; id: string }) {
  return runAction(["ceo", "purchaser", "accounting"], async () => {
    const supabase = await createClient();
    const docId = id.parse(input.id);
    if (input.kind === "po") {
      const { data } = await supabase.from("purchase_order_pos").select("file_path, file_name").eq("id", docId).maybeSingle();
      if (!data) throw new UserError("PO file not found.");
      return createDownloadUrl("purchase-receipts", data.file_path, data.file_name);
    }
    const { data } = await supabase.from("purchase_payments").select("receipt_path, receipt_file_name").eq("id", docId).maybeSingle();
    if (!data) throw new UserError("Receipt not found.");
    return createDownloadUrl("purchase-receipts", data.receipt_path, data.receipt_file_name);
  });
}
