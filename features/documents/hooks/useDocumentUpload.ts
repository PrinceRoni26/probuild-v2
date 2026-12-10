"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { prepareDocumentUploadAction, recordDocumentAction } from "@/actions/documents";
import { getBrowserClient } from "@/lib/supabase/client";
import type { DocumentCategory } from "@/types/app";

/** Browsers sometimes leave the type empty (e.g. Office files on Windows): fall back to the extension. */
const TYPE_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
};
const fileType = (file: File) => file.type || TYPE_BY_EXTENSION[file.name.split(".").pop()?.toLowerCase() ?? ""] || "";

/**
 * Document upload in three steps (D-135): the server checks the file and access and hands out a
 * one-time link; the browser sends the file straight to Storage; the server records it. Any
 * failure becomes a message, never the "This page couldn't load" screen.
 */
export function useDocumentUpload(projectId: string) {
  const [uploading, setUploading] = useState(false);
  const router = useRouter();

  async function upload(file: File | null, category: DocumentCategory) {
    if (!file || file.size === 0) {
      toast.error("Choose a file to upload.");
      return false;
    }
    setUploading(true);
    try {
      const details = { projectId, category, fileName: file.name, fileType: fileType(file), fileSize: file.size };
      const prepared = await prepareDocumentUploadAction(details);
      if (!prepared.ok) {
        toast.error(prepared.error);
        return false;
      }
      const { error } = await getBrowserClient().storage.from("project-documents")
        .uploadToSignedUrl(prepared.data.path, prepared.data.token, file, { contentType: details.fileType });
      if (error) {
        toast.error("The file did not upload. Check your connection and try again.");
        return false;
      }
      const recorded = await recordDocumentAction({ ...details, path: prepared.data.path });
      if (!recorded.ok) {
        toast.error(recorded.error);
        return false;
      }
      toast.success("Document uploaded.");
      router.refresh();
      return true;
    } catch (error) {
      console.error("Document upload failed", error);
      toast.error("The upload was interrupted. Check your connection and try again.");
      return false;
    } finally {
      setUploading(false);
    }
  }

  return { upload, uploading };
}
