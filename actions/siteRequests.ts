"use server";

import { ENGINEER_ROLES } from "@/lib/auth/routeAccess";
import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createDownloadUrl, removePrivateFile, safeFileName, uploadPrivateFile } from "@/lib/supabase/storage";
import { runAction, throwIfRpcError, UserError, type ActionResult } from "@/lib/actionResult";
import { schedulePushFlush } from "@/lib/push/sendPush";
import { id, isoDate, optionalText, quantity, requiredText, sqlNull, version } from "@/lib/validation";

// PUBLIC actions (no sign-in, D-035). Each validates here, then calls one anon-callable
// RPC that re-validates, rate-limits and writes the audit row. The rest of the purchase
// flow (CEO, purchaser, deliveries) is unchanged.

const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_PHOTOS = 3;
const PRIORITIES = ["low", "medium", "high", "urgent"] as const;

const sender = {
  name: requiredText("Your name", 100).refine((value) => value.length >= 2, "Enter your name."),
  phone: z.string().trim().transform((value) => value.replace(/[^0-9+]/g, ""))
    .refine((value) => /^\+?[0-9]{7,15}$/.test(value), "Enter a valid phone number."),
};

const fields = {
  quantity: quantity("Quantity"),
  neededBy: isoDate("Needed-by date"),
  priority: z.enum(PRIORITIES, { message: "Choose how urgent it is." }),
  notes: optionalText("Notes", 1000),
  aboveReason: optionalText("Reason for going above the plan", 1000),
};

const submitSchema = z.object({
  projectId: z.uuid({ message: "Choose the project." }),
  estimateItemId: z.uuid().nullable(),
  itemName: z.string().trim().max(200).optional(),
  unit: z.string().trim().max(40).optional(),
  ...sender,
  ...fields,
});

function publicError(error: unknown): ActionResult<never> {
  if (error instanceof UserError) return { ok: false, error: error.message };
  if (error instanceof z.ZodError) return { ok: false, error: error.issues[0]?.message ?? "Check the form and try again." };
  console.error(error);
  return { ok: false, error: "Could not send. Check your connection and try again." };
}

function field(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : undefined;
}

/** PUBLIC: one item to the CEO, with optional photos. */
export async function submitSiteRequestAction(formData: FormData): Promise<ActionResult<{ requestNo: number }>> {
  const uploaded: string[] = [];
  try {
    // Bot trap: a hidden field people never fill. Pretend success so bots learn nothing.
    if (field(formData, "website")) return { ok: true, data: { requestNo: 0 } };
    const value = submitSchema.parse({
      projectId: field(formData, "projectId"),
      estimateItemId: field(formData, "estimateItemId") || null,
      itemName: field(formData, "itemName"),
      unit: field(formData, "unit"),
      name: field(formData, "name"),
      phone: field(formData, "phone"),
      quantity: field(formData, "quantity"),
      neededBy: field(formData, "neededBy"),
      priority: field(formData, "priority"),
      notes: field(formData, "notes"),
      aboveReason: field(formData, "aboveReason"),
    });
    if (!value.estimateItemId && (!value.itemName || !value.unit)) throw new UserError("Enter the item name and unit.");

    const photos = formData.getAll("photos").filter((entry): entry is File => entry instanceof File && entry.size > 0);
    if (photos.length > MAX_PHOTOS) throw new UserError(`Attach at most ${MAX_PHOTOS} photos.`);
    for (const photo of photos) {
      if (!PHOTO_TYPES.has(photo.type)) throw new UserError("Photos must be JPG, PNG or WebP images.");
      if (photo.size > MAX_PHOTO_BYTES) throw new UserError("Each photo must be 5 MB or smaller.");
    }
    const folder = `site-requests/${value.projectId}/${randomUUID()}`;
    const photoRows = [];
    for (const photo of photos) {
      const path = `${folder}/${randomUUID()}-${safeFileName(photo.name)}`;
      await uploadPrivateFile("site-request-photos", path, photo);
      uploaded.push(path);
      photoRows.push({ path, file_name: photo.name.slice(0, 120) || "photo", mime_type: photo.type, size_bytes: photo.size });
    }

    // No session here: runs as anon, which may call only the public site RPCs.
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("submit_site_purchase_request", {
      p_project_id: value.projectId,
      p_name: value.name,
      p_phone: value.phone,
      p_estimate_item_id: sqlNull(value.estimateItemId),
      p_item_name: value.itemName ?? "",
      p_unit: value.unit ?? "",
      p_quantity: value.quantity,
      p_needed_by: value.neededBy,
      p_priority: value.priority,
      p_notes: value.notes ?? "",
      p_above_reason: value.aboveReason ?? "",
      p_photos: photoRows,
    });
    throwIfRpcError(error);
    revalidatePath("/", "layout");
    schedulePushFlush();
    return { ok: true, data: { requestNo: Number(data) } };
  } catch (error) {
    await Promise.all(uploaded.map((path) => removePrivateFile("site-request-photos", path).catch(() => undefined)));
    return publicError(error);
  }
}

const resubmitSchema = z.object({ id, version, ...sender, ...fields });

/** PUBLIC: edit and resend a returned site request (anyone on the page, per owner). */
export async function resubmitSiteRequestAction(input: z.input<typeof resubmitSchema>): Promise<ActionResult> {
  try {
    const value = resubmitSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("resubmit_site_purchase_request", {
      p_id: value.id, p_version: value.version, p_name: value.name, p_phone: value.phone,
      p_quantity: value.quantity, p_needed_by: value.neededBy, p_priority: value.priority,
      p_notes: value.notes ?? "", p_above_reason: value.aboveReason ?? "",
    });
    throwIfRpcError(error);
    revalidatePath("/", "layout");
    schedulePushFlush();
    return { ok: true, data: null };
  } catch (error) {
    return publicError(error);
  }
}

const cancelSchema = z.object({ id, version, ...sender, reason: requiredText("Reason", 900) });

/** PUBLIC: cancel a site request before the CEO approves it. */
export async function cancelSiteRequestAction(input: z.input<typeof cancelSchema>): Promise<ActionResult> {
  try {
    const value = cancelSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("cancel_site_purchase_request", {
      p_id: value.id, p_version: value.version, p_name: value.name, p_phone: value.phone, p_reason: value.reason,
    });
    throwIfRpcError(error);
    revalidatePath("/", "layout");
    schedulePushFlush();
    return { ok: true, data: null };
  } catch (error) {
    return publicError(error);
  }
}

// Signed-in viewers -------------------------------------------------------------------------

/** Signed links to a request's site photos, after an RLS read confirms access. */
export async function getRequestPhotoUrlsAction(input: { requestId: string }) {
  return runAction(["ceo", ...ENGINEER_ROLES, "purchaser"], async () => {
    const requestId = id.parse(input.requestId);
    const supabase = await createClient();
    const { data } = await supabase.from("purchase_request_photos").select("storage_path, file_name").eq("request_id", requestId);
    if (!data?.length) throw new UserError("No photos on this request.");
    return Promise.all(data.map(async (photo) => ({
      name: photo.file_name,
      url: await createDownloadUrl("site-request-photos", photo.storage_path, photo.file_name),
    })));
  });
}
