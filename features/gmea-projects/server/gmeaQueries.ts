import "server-only";
import { APP_ROLES, requireRole } from "@/features/gmea-legacy/server/auth";
import type {
  ContractPaymentTermInput,
  GmeaExpenseOptions,
  GmeaProject,
} from "@/features/gmea-projects/types";
import {
  gmeaReader,
  type DataRow,
  type ReceiptRow,
} from "@/features/gmea-projects/server/gmeaDatabase";
import { readAllGmeaRows } from "@/features/gmea-projects/server/readAllGmeaRows";
import { projectColor } from "@/features/gmea-projects/utils/projectAppearance";

export async function requireGmeaAccess(write = false) {
  const auth = await requireRole(
    write ? APP_ROLES.GMEA : [APP_ROLES.GMEA, APP_ROLES.CEO],
  );
  if (!auth.profile.is_active) throw new Error("This account is inactive.");
  return auth;
}

function unpack<T extends Record<string, unknown>>(rows: DataRow[]) {
  return [...rows]
    .sort(
      (left, right) =>
        Number(left.data.sort_order ?? 0) -
        Number(right.data.sort_order ?? 0),
    )
    .map((row) => ({ ...row.data, id: row.id }) as T & { id: string });
}

export async function getGmeaProjects(id?: string): Promise<GmeaProject[]> {
  const { user, profile } = await requireGmeaAccess();
  const db = await gmeaReader();
  const projects = await readAllGmeaRows((from, to) => {
    const query = db
      .from("gmea_projects")
      .select("*")
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to);
    return id ? query.eq("id", id) : query;
  });
  const output: GmeaProject[] = [];

  for (let offset = 0; offset < projects.length; offset += 100) {
    const batch = projects.slice(offset, offset + 100);
    const ids = batch.map((project) => project.id);
    const [expenses, collections, receipts, partners, notifications] = await Promise.all([
      readAllGmeaRows((from, to) =>
        db
          .from("gmea_expenses")
          .select("*")
          .in("project_id", ids)
          .order("created_at")
          .order("id")
          .range(from, to),
      ),
      readAllGmeaRows((from, to) =>
        db
          .from("gmea_collections")
          .select("*")
          .in("project_id", ids)
          .order("created_at")
          .order("id")
          .range(from, to),
      ),
      readAllGmeaRows((from, to) =>
        db
          .from("gmea_collection_receipts")
          .select("*")
          .in("project_id", ids)
          .order("received_date")
          .order("recorded_at")
          .order("id")
          .range(from, to),
      ),
      readAllGmeaRows((from, to) =>
        db
          .from("gmea_partners")
          .select("*")
          .in("project_id", ids)
          .order("created_at")
          .order("id")
          .range(from, to),
      ),
      profile.role === APP_ROLES.CEO
        ? readAllGmeaRows((from, to) =>
            db
              .from("gmea_expense_notifications")
              .select("*")
              .eq("recipient_id", user.id)
              .is("read_at", null)
              .in("project_id", ids)
              .order("created_at")
              .order("id")
              .range(from, to),
          )
        : Promise.resolve([]),
    ]);

    const unreadExpenseIds = new Set(
      notifications.map((notification) => notification.expense_id),
    );

    output.push(
      ...(batch.map((project) => ({
        ...project,
        title: project.title?.trim() || project.name,
        color: projectColor(project),
        contract_amount: Number(project.contract_amount),
        tax_rate: Number(project.tax_rate ?? 0),
        status: project.status === "completed" ? "completed" : "active",
        completed_at: project.completed_at ?? null,
        completed_by: project.completed_by ?? null,
        expenses: unpack(
          expenses.filter((row) => row.project_id === project.id),
        ).map((expense) => ({
          ...expense,
          is_new: unreadExpenseIds.has(String(expense.id)),
        })),
        payment_terms: unpack<ContractPaymentTermInput>(
          collections.filter((row) => row.project_id === project.id),
        ).map((term) => ({
          ...term,
          value_mode: term.value_mode === "percentage" ? "percentage" : "fixed",
          percentage:
            term.value_mode === "percentage" ? Number(term.percentage) : null,
          amount: Number(term.amount),
          receipts: (receipts as ReceiptRow[])
            .filter((receipt) => receipt.term_id === term.id)
            .map((receipt) => ({ ...receipt, amount: Number(receipt.amount) })),
        })),
        partners: unpack(
          partners.filter((row) => row.project_id === project.id),
        ),
      })) as unknown as GmeaProject[]),
    );
  }
  return output;
}

export async function getGmeaExpenseOptions(): Promise<GmeaExpenseOptions> {
  await requireGmeaAccess();
  const db = await gmeaReader();
  const rows = await readAllGmeaRows((from, to) =>
    db
      .from("gmea_expense_options")
      .select("*")
      .order("value")
      .range(from, to),
  );
  const values = (field: string) =>
    rows
      .filter((row) => row.field === field)
      .map((row) => row.value)
      .filter(Boolean);
  return {
    suppliers: values("supplier"),
    methods: values("method"),
    invoiceNames: values("invoice_name"),
  };
}
