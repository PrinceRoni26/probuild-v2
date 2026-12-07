"use server";

import { ENGINEER_ROLES } from "@/lib/auth/routeAccess";
import { randomUUID } from "crypto";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createDownloadUrl, removePrivateFile, safeFileName, uploadPrivateFile } from "@/lib/supabase/storage";
import { runAction, throwIfRpcError, UserError } from "@/lib/actionResult";
import { id, optionalText } from "@/lib/validation";

const DOCUMENT_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "image/png",
  "image/jpeg",
]);
const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
const CATEGORIES = ["plans", "reports", "permits", "contracts", "photos", "forms", "other"] as const;

export async function uploadDocumentAction(formData: FormData) {
  return runAction(["ceo", ...ENGINEER_ROLES], async () => {
    const value = z
      .object({ projectId: id, category: z.enum(CATEGORIES, { message: "Choose a category." }) })
      .parse({ projectId: formData.get("projectId"), category: formData.get("category") });
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) throw new UserError("Choose a file to upload.");
    if (file.size > MAX_DOCUMENT_BYTES) throw new UserError("Documents must be 10 MB or smaller.");
    if (!DOCUMENT_TYPES.has(file.type)) {
      throw new UserError("Upload a PDF, Word, Excel, PNG, or JPEG file.");
    }

    const supabase = await createClient();
    const { data: allowed } = await supabase.rpc("can_upload_project_document", {
      p_project_id: value.projectId,
    });
    if (!allowed) throw new UserError("You cannot upload documents to this project.");

    const path = `${value.projectId}/${randomUUID()}-${safeFileName(file.name)}`;
    await uploadPrivateFile("project-documents", path, file);
    const { error } = await supabase.rpc("record_project_document", {
      p_project_id: value.projectId,
      p_category: value.category,
      p_file_name: file.name.slice(0, 255),
      p_storage_path: path,
      p_mime_type: file.type,
      p_file_size: file.size,
    });
    if (error) await removePrivateFile("project-documents", path);
    throwIfRpcError(error);
    return null;
  });
}

const removeSchema = z.object({ id, reason: optionalText("Reason", 500) });

export async function removeDocumentAction(input: z.input<typeof removeSchema>) {
  return runAction(["ceo", ...ENGINEER_ROLES], async () => {
    const value = removeSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("remove_project_document", {
      p_id: value.id,
      p_reason: value.reason ?? "",
    });
    throwIfRpcError(error);
    return null;
  });
}

/** Signed download link. The RLS-filtered read decides access. */
export async function getDocumentUrlAction(documentId: string) {
  return runAction(["ceo", ...ENGINEER_ROLES], async () => {
    const supabase = await createClient();
    const { data } = await supabase
      .from("project_documents")
      .select("storage_path, file_name, removed_at")
      .eq("id", id.parse(documentId))
      .maybeSingle();
    if (!data || data.removed_at) throw new UserError("Document not found.");
    return createDownloadUrl("project-documents", data.storage_path, data.file_name);
  });
}
