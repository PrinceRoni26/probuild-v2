"use server";
import { revalidatePath } from "next/cache";
import type { Json } from "@/types/database";
import {
  getGmeaExpenseOptions,
  getGmeaProjects,
  requireGmeaAccess,
} from "@/features/gmea-projects/server/gmeaQueries";
import { gmeaWriter } from "@/features/gmea-projects/server/gmeaDatabase";
import {
  normalizeMutation,
  validId,
} from "@/features/gmea-projects/utils/gmeaValidation";
import type { GmeaMutation } from "@/features/gmea-projects/types";
import { APP_ROLES, requireRole } from "@/features/gmea-legacy/server/auth";
import { protectWorkbookBalances } from "@/features/gmea-projects/utils/workbookBalanceProtection";
import { rememberGmeaInputOptions } from "@/features/gmea-inputs/server/rememberGmeaInputOptions";

export async function getGmeaProjectsDataAction() {
  return getGmeaProjects();
}

export async function getGmeaProjectDataAction(projectId: string) {
  validId(projectId);
  const { profile } = await requireGmeaAccess();
  const [[project], expenseOptions] = await Promise.all([
    getGmeaProjects(projectId),
    profile.role === APP_ROLES.GMEA
      ? getGmeaExpenseOptions()
      : Promise.resolve({ suppliers: [], methods: [], invoiceNames: [] }),
  ]);
  return { project: project ?? null, expenseOptions };
}

export async function saveGmeaProjectAction(
  projectId: string | null,
  version: number | null,
  input: GmeaMutation,
) {
  await requireGmeaAccess(true);
  let command = normalizeMutation(input);
  if (projectId) {
    validId(projectId);
    if (!Number.isInteger(version) || (version ?? 0) < 1)
      throw new Error("Reload this project before saving.");
    const [project] = await getGmeaProjects(projectId);
    if (!project || project.version !== version) throw new Error("This project changed. Reload before saving again.");
    command = protectWorkbookBalances(command, project);
  } else if (command.kind !== "create_project")
    throw new Error("Create a project first.");
  if (command.kind === "expense") await rememberGmeaInputOptions({ supplier: command.value.supplier, method: command.value.method, invoice_name: command.value.invoice_name });
  if (command.kind === "record_receipt") await rememberGmeaInputOptions({ method: command.value.method });
  const { data, error } = await (await gmeaWriter()).rpc("gmea_mutate_project", {
    p_project: projectId,
    p_version: version,
    p_command: command as unknown as Json,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/gmea-projects");
  revalidatePath("/gmea-overview");
  revalidatePath("/gmea-dashboard");
  revalidatePath("/gmea-projects/" + data);
  return data;
}

export async function getUnreadGmeaExpenseCountAction() {
  const { user, profile } = await requireRole(APP_ROLES.CEO);
  if (!profile.is_active) throw new Error("This account is inactive.");
  const { count, error } = await (await gmeaWriter())
    .from("gmea_expense_notifications")
    .select("id", { count: "exact", head: true })
    .eq("recipient_id", user.id)
    .is("read_at", null);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function markGmeaExpenseViewedAction(
  projectId: string,
  expenseId: string,
) {
  validId(projectId);
  validId(expenseId);
  const { profile } = await requireRole(APP_ROLES.CEO);
  if (!profile.is_active) throw new Error("This account is inactive.");
  const { error } = await (await gmeaWriter()).rpc("gmea_mark_expense_viewed", {
    p_project: projectId,
    p_expense: expenseId,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/gmea-projects");
  revalidatePath("/gmea-overview");
  revalidatePath("/gmea-dashboard");
  revalidatePath("/gmea-projects/" + projectId);
}
