"use server";

import { randomUUID } from "crypto";
import { z } from "zod";
import { ESTIMATOR_ROLES } from "@/lib/auth/routeAccess";
import { createClient } from "@/lib/supabase/server";
import { removePrivateFile, safeFileName, uploadPrivateFile } from "@/lib/supabase/storage";
import { runAction, throwIfRpcError, UserError } from "@/lib/actionResult";
import { id } from "@/lib/validation";
import { readGrid } from "@/features/estimates/server/clientBoqGrid";
import type { ClientLayout } from "@/features/estimates/utils/clientBoq/types";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const MAX_BYTES = 10 * 1024 * 1024;

/** The client's BOQ workbook, checked: an .xlsx of 10 MB or less. */
function clientFile(form: FormData) {
  const file = form.get("file");
  if (!(file instanceof File) || file.size <= 0) throw new UserError("Choose the client's BOQ Excel file.");
  if (file.size > MAX_BYTES) throw new UserError("The file must be 10 MB or smaller.");
  if (!/\.xlsx$/i.test(file.name)) throw new UserError("Upload an Excel .xlsx file. Ask the client for Excel instead of PDF, or save an old .xls as .xlsx.");
  return file;
}

const row = z.number().int().min(1).max(3000);
const col = z.number().int().min(1).max(30);
const layoutSchema = z.object({
  sheet: z.string().min(1).max(100),
  headerRow: row,
  columns: z.object({ itemNo: col, description: col, quantity: col, unit: col, cost: col, total: col.nullable() }),
  tableEnd: row,
  itemRow: row,
  lineRow: row,
  summaryStart: row.nullable(),
  summaryEnd: row.nullable(),
  footerStart: row.nullable(),
  footerEnd: row.nullable(),
  details: z.array(z.object({ row, col, label: z.string().trim().min(1).max(60), value: z.string().max(300) })).max(12),
  preparedBy: z.object({ row, col, titleRow: row.nullable() }).nullable(),
});

export type ClientFormat = { id: string; name: string; fileName: string; layout: ClientLayout };

/**
 * Reads the client's workbook into a grid for the "Upload new format" step (D-150), so the
 * estimator can check what Probuild found. Nothing is stored yet.
 */
export async function readClientBoqAction(form: FormData) {
  return runAction([...ESTIMATOR_ROLES], async () => {
    const file = clientFile(form);
    const sheet = form.get("sheet");
    try {
      const { sheets, grid } = await readGrid(Buffer.from(await file.arrayBuffer()), typeof sheet === "string" && sheet ? sheet : undefined);
      if (!grid.rows.length) throw new UserError("This sheet is empty. Pick another sheet.");
      return { sheets, grid };
    } catch (error) {
      if (error instanceof UserError) throw error;
      console.error("Client BOQ read failed", error);
      throw new UserError("This Excel file could not be read. Open it in Excel, save it again as .xlsx, and retry.");
    }
  }, { revalidate: false });
}

/** The saved client formats, newest first. Read through RLS. */
export async function listClientFormatsAction() {
  return runAction(["ceo", ...ESTIMATOR_ROLES], async (): Promise<ClientFormat[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase.from("client_formats").select("id, name, file_name, layout").eq("is_active", true).order("created_at", { ascending: false });
    if (error) {
      console.error("Client formats read failed", error);
      throw new UserError("Saved formats could not be loaded. Run the latest database update, then try again.");
    }
    return (data ?? []).map((format) => ({ id: format.id, name: format.name, fileName: format.file_name, layout: format.layout as unknown as ClientLayout }));
  }, { revalidate: false });
}

/** Saves a client's workbook as a named format, for any estimate to use. */
export async function saveClientFormatAction(form: FormData) {
  return runAction([...ESTIMATOR_ROLES], async (): Promise<ClientFormat> => {
    const file = clientFile(form);
    const name = z.string().trim().min(1, "Give the format a name.").max(120).parse(form.get("name"));
    const layout = layoutSchema.parse(JSON.parse(String(form.get("layout") ?? "null")));

    const path = `client-formats/${randomUUID()}-${safeFileName(file.name)}`;
    await uploadPrivateFile("estimate-files", path, new File([await file.arrayBuffer()], file.name, { type: XLSX }));
    const supabase = await createClient();
    const { data: formatId, error } = await supabase.rpc("save_client_format", {
      p_name: name, p_file_name: file.name.slice(0, 255), p_storage_path: path, p_mime_type: XLSX, p_file_size: file.size, p_layout: layout,
    });
    if (error) await removePrivateFile("estimate-files", path);
    throwIfRpcError(error);
    return { id: formatId as string, name, fileName: file.name, layout };
  }, { revalidate: false });
}

/** Deletes a saved format and its file. */
export async function deleteClientFormatAction(formatId: string) {
  return runAction([...ESTIMATOR_ROLES, "ceo"], async () => {
    const supabase = await createClient();
    const { data: path, error } = await supabase.rpc("delete_client_format", { p_id: id.parse(formatId) });
    throwIfRpcError(error);
    if (path) await removePrivateFile("estimate-files", path);
    return null;
  }, { revalidate: false });
}
