"use server";

import { ENGINEER_ROLES } from "@/lib/auth/routeAccess";
import { randomUUID } from "crypto";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createDownloadUrl, createUploadToken, removePrivateFile, safeFileName, storedFileInfo } from "@/lib/supabase/storage";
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

const uploadSchema = z.object({
  projectId: id,
  category: z.enum(CATEGORIES, { message: "Choose a category." }),
  fileName: z.string().trim().min(1, "Choose a file to upload.").max(255),
  fileType: z.string(),
  fileSize: z.number().int(),
});

/**
 * Step 1 of an upload (D-135): checks the file and the caller's access, then returns a one-time
 * link so the browser sends the file straight to Storage (no 10 MB trip through the server).
 */
export async function prepareDocumentUploadAction(input: z.input<typeof uploadSchema>) {
  return runAction(["ceo", ...ENGINEER_ROLES], async () => {
    const value = uploadSchema.parse(input);
    if (value.fileSize <= 0) throw new UserError("Choose a file to upload.");
    if (value.fileSize > MAX_DOCUMENT_BYTES) throw new UserError("Documents must be 10 MB or smaller.");
    if (!DOCUMENT_TYPES.has(value.fileType)) throw new UserError("Upload a PDF, Word, Excel, PNG, or JPEG file.");

    const supabase = await createClient();
    const { data: allowed } = await supabase.rpc("can_upload_project_document", { p_project_id: value.projectId });
    if (!allowed) throw new UserError("You cannot upload documents to this project.");

    const path = `${value.projectId}/${randomUUID()}-${safeFileName(value.fileName)}`;
    const token = await createUploadToken("project-documents", path);
    return { path, token };
  }, { revalidate: false });
}

/** Step 2 (D-135): once the browser has uploaded the file, record it; remove the file if that fails. */
export async function recordDocumentAction(input: z.input<typeof uploadSchema> & { path: string }) {
  return runAction(["ceo", ...ENGINEER_ROLES], async () => {
    const value = uploadSchema.parse(input);
    const path = z.string().max(400).parse(input.path);
    if (!path.startsWith(`${value.projectId}/`) || path.includes("..")) throw new UserError("Document path is invalid.");

    // Trust what Storage received, not what the browser says it sent.
    const stored = await storedFileInfo("project-documents", path);
    if (!stored) throw new UserError("The upload did not finish. Try again.");
    const type = stored.contentType ?? value.fileType;
    if (stored.size > MAX_DOCUMENT_BYTES || !DOCUMENT_TYPES.has(type)) {
      await removePrivateFile("project-documents", path);
      throw new UserError("Upload a PDF, Word, Excel, PNG, or JPEG file of 10 MB or less.");
    }

    const supabase = await createClient();
    const { error } = await supabase.rpc("record_project_document", {
      p_project_id: value.projectId,
      p_category: value.category,
      p_file_name: value.fileName.slice(0, 255),
      p_storage_path: path,
      p_mime_type: type,
      p_file_size: stored.size,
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
    // Where the file is stored; the RLS read also confirms this user can see the document.
    const { data: document } = await supabase
      .from("project_documents").select("storage_path").eq("id", value.id).maybeSingle();
    const { error } = await supabase.rpc("remove_project_document", {
      p_id: value.id,
      p_reason: value.reason ?? "",
    });
    throwIfRpcError(error);
    // D-140: once the RPC has removed it (and checked who may), delete the file from Storage too.
    // The row stays as the history of what was uploaded and removed.
    if (document?.storage_path) await removePrivateFile("project-documents", document.storage_path);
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
