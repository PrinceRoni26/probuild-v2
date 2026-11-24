"use server";

import { randomUUID } from "crypto";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createDownloadUrl, removePrivateFile, safeFileName, uploadPrivateFile } from "@/lib/supabase/storage";
import { runAction, throwIfRpcError, UserError, type ActionResult } from "@/lib/actionResult";
import { id, isoDate, optionalText, quantity, requiredText, sqlNull, version } from "@/lib/validation";

const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_PHOTOS = 3;

const lineSchema = z.object({
  itemName: requiredText("Item", 200),
  quantity: quantity("Quantity"),
  unit: requiredText("Unit", 40),
});

const publicSchema = z.object({
  projectId: z.uuid({ message: "Choose the project." }),
  name: requiredText("Your name", 100).refine((value) => value.length >= 2, "Enter your name."),
  phone: z.string().trim().transform((value) => value.replace(/[^0-9+]/g, ""))
    .refine((value) => /^\+?[0-9]{7,15}$/.test(value), "Enter a valid phone number."),
  neededBy: isoDate("Needed-by date"),
  notes: optionalText("Notes", 1000),
  lines: z.array(lineSchema).min(1, "Add at least one item.").max(20, "Send at most 20 items at a time."),
});

export type SiteRequestReceipt = { requestNo: number; engineerName: string };

/**
 * PUBLIC — no sign-in (D-034). Validates, uploads photos, then calls the one
 * anon-callable RPC, which re-validates and rate-limits. Uploaded photos are
 * removed if the RPC fails.
 */
export async function submitSiteRequestAction(formData: FormData): Promise<ActionResult<SiteRequestReceipt>> {
  const uploaded: string[] = [];
  try {
    // Bot trap: a hidden field people never fill. Pretend success so bots learn nothing.
    if (String(formData.get("website") ?? "") !== "") return { ok: true, data: { requestNo: 0, engineerName: "the site engineer" } };

    let lines: unknown;
    try {
      lines = JSON.parse(String(formData.get("lines") ?? "[]"));
    } catch {
      throw new UserError("Add at least one item.");
    }
    const value = publicSchema.parse({
      projectId: formData.get("projectId"),
      name: formData.get("name"),
      phone: formData.get("phone"),
      neededBy: formData.get("neededBy"),
      notes: formData.get("notes") ?? undefined,
      lines,
    });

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

    // No session here: this runs as anon, which may only call submit_site_request.
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("submit_site_request", {
      p_project_id: value.projectId,
      p_name: value.name,
      p_phone: value.phone,
      p_needed_by: value.neededBy,
      p_notes: value.notes ?? "",
      p_lines: value.lines.map((line) => ({ item_name: line.itemName, quantity: line.quantity, unit: line.unit })),
      p_photos: photoRows,
    });
    throwIfRpcError(error);
    const row = data?.[0];
    return { ok: true, data: { requestNo: row?.request_no ?? 0, engineerName: row?.engineer_name ?? "the site engineer" } };
  } catch (error) {
    await Promise.all(uploaded.map((path) => removePrivateFile("site-request-photos", path).catch(() => undefined)));
    if (error instanceof UserError) return { ok: false, error: error.message };
    if (error instanceof z.ZodError) return { ok: false, error: error.issues[0]?.message ?? "Check the form and try again." };
    console.error(error);
    return { ok: false, error: "Could not send the request. Check your connection and try again." };
  }
}

// Site engineer ---------------------------------------------------------------------------

const PRIORITIES = ["low", "medium", "high", "urgent"] as const;

const forwardSchema = z.object({
  lineId: id,
  estimateItemId: z.uuid().nullable(),
  itemName: z.string().trim().max(200).optional(),
  unit: z.string().trim().max(40).optional(),
  quantity: quantity("Quantity"),
  neededBy: isoDate("Needed-by date"),
  priority: z.enum(PRIORITIES, { message: "Choose a priority." }),
  purchaserId: z.uuid({ message: "Choose the purchaser." }),
  notes: optionalText("Notes", 1000),
  aboveReason: optionalText("Reason for going above the estimate", 1000),
});

/** Turns one site line into a normal purchase request (same rules as one typed in). */
export async function forwardSiteLineAction(input: z.input<typeof forwardSchema>) {
  return runAction(["engineer"], async () => {
    const value = forwardSchema.parse(input);
    if (!value.estimateItemId && (!value.itemName || !value.unit)) {
      throw new UserError("Enter the item name and unit for an unplanned purchase.");
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("forward_site_request_line", {
      p_line_id: value.lineId,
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
    throwIfRpcError(error);
    return null;
  });
}

const dismissLineSchema = z.object({ lineId: id, reason: requiredText("Reason", 1000) });

export async function dismissSiteLineAction(input: z.input<typeof dismissLineSchema>) {
  return runAction(["engineer"], async () => {
    const value = dismissLineSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("dismiss_site_request_line", { p_line_id: value.lineId, p_reason: value.reason });
    throwIfRpcError(error);
    return null;
  });
}

const dismissSchema = z.object({ id, version, reason: requiredText("Reason", 1000) });

export async function dismissSiteRequestAction(input: z.input<typeof dismissSchema>) {
  return runAction(["engineer"], async () => {
    const value = dismissSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("dismiss_site_request", { p_id: value.id, p_version: value.version, p_reason: value.reason });
    throwIfRpcError(error);
    return null;
  });
}

/** Signed link to a site photo, after an RLS read confirms the viewer may see it. */
export async function getSitePhotoUrlAction(input: { id: string }) {
  return runAction(["engineer", "ceo"], async () => {
    const photoId = id.parse(input.id);
    const supabase = await createClient();
    const { data } = await supabase.from("site_request_photos").select("storage_path, file_name").eq("id", photoId).maybeSingle();
    if (!data) throw new UserError("Photo not found.");
    return { url: await createDownloadUrl("site-request-photos", data.storage_path, data.file_name) };
  });
}
