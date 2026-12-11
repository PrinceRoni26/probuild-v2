import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

/**
 * Service-role storage access. Use ONLY for file upload/remove and signed
 * download links, and only after an RLS read or RPC has confirmed the caller
 * may access the file. Never use it to read or write tables.
 */
function storageAdmin() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  ).storage;
}

export type StorageBucket =
  | "project-documents" | "purchase-receipts" | "estimate-files" | "site-request-photos" | "expense-proofs";

export async function uploadPrivateFile(bucket: StorageBucket, path: string, file: File) {
  const bytes = Buffer.from(await file.arrayBuffer());
  const { error } = await storageAdmin()
    .from(bucket)
    .upload(path, bytes, { contentType: file.type, upsert: false });
  if (error) throw new Error(`Upload failed. ${error.message}`);
}

/**
 * One-time upload link, so the browser sends the file straight to Storage instead of through a
 * server action (D-135). Call only after an RPC has confirmed the caller may upload here.
 */
export async function createUploadToken(bucket: StorageBucket, path: string) {
  const { data, error } = await storageAdmin().from(bucket).createSignedUploadUrl(path);
  if (error || !data?.token) throw new Error(`Unable to prepare the upload. ${error?.message ?? ""}`.trim());
  return data.token;
}

/** Size and type Storage recorded for an uploaded file, or null when it is not there. */
export async function storedFileInfo(bucket: StorageBucket, path: string) {
  const { data, error } = await storageAdmin().from(bucket).info(path);
  if (error || !data) return null;
  return { size: Number(data.size ?? 0), contentType: data.contentType ?? null };
}

export async function removePrivateFile(bucket: StorageBucket, path: string) {
  await storageAdmin().from(bucket).remove([path]);
}

/** Removes many files of one bucket (e.g. everything of an erased project, D-140). */
export async function removePrivateFiles(bucket: StorageBucket, paths: string[]) {
  for (let start = 0; start < paths.length; start += 100) {
    const { error } = await storageAdmin().from(bucket).remove(paths.slice(start, start + 100));
    if (error) console.error(`Could not remove files from ${bucket}`, error);
  }
}

export async function createDownloadUrl(bucket: StorageBucket, path: string, fileName: string) {
  const { data, error } = await storageAdmin()
    .from(bucket)
    .createSignedUrl(path, 60, { download: fileName });
  if (error || !data?.signedUrl) throw new Error("Unable to prepare the download.");
  return data.signedUrl;
}

/** Short-lived link that opens in the browser (for previews), not as a download. */
export async function createViewUrl(bucket: StorageBucket, path: string) {
  const { data, error } = await storageAdmin().from(bucket).createSignedUrl(path, 300);
  if (error || !data?.signedUrl) throw new Error("Unable to prepare the preview.");
  return data.signedUrl;
}

export function safeFileName(name: string) {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return (cleaned || "file").slice(-120);
}

/** A stored file's bytes (e.g. a client BOQ to fill in, D-150). Call only after an RLS read confirmed access. */
export async function downloadPrivateFile(bucket: StorageBucket, path: string) {
  const { data, error } = await storageAdmin().from(bucket).download(path);
  if (error || !data) throw new Error("Unable to read the stored file.");
  return Buffer.from(await data.arrayBuffer());
}
