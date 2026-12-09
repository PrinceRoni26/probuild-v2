import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Session } from "@/lib/auth/session";
import type {
  BoqItemWithLines, EstimateFileRow, EstimateItemRow, EstimateRow, ExpenseWithAllocations, PersonOption, ProgressUpdateRow,
  ProjectDocumentRow, ProjectRow, RequestWithOrders,
} from "@/types/app";
import { getExpenses } from "@/features/accounting/server/getExpenses";
import { getPeople } from "@/features/projects/server/getProjects";
import { normalizeRequests, REQUEST_WITH_ORDERS } from "@/features/purchasing/server/getPurchaseQueues";

export type EstimateWithItems = EstimateRow & {
  boq: BoqItemWithLines[];
  /** All detailed lines, flattened (BOQ order, then line order). */
  items: EstimateItemRow[];
  files: EstimateFileRow[];
};

export type Viewer = {
  userId: string;
  role: Session["profile"]["role"];
  isEstimateEngineer: boolean;
  isSiteEngineer: boolean;
};

export type ProjectWorkspace = {
  project: ProjectRow;
  approvedEstimate: EstimateWithItems | null;
  openEstimate: EstimateWithItems | null;
  purchases: RequestWithOrders[];
  progress: ProgressUpdateRow[];
  documents: ProjectDocumentRow[];
  /** Accounting's expenses (CEO and Accounting only; empty for everyone else). */
  expenses: ExpenseWithAllocations[];
  people: PersonOption[];
  viewer: Viewer;
};

type EstimateQueryRow = EstimateRow & {
  boq: (BoqItemWithLines & { lines: EstimateItemRow[] })[] | null;
  files: EstimateFileRow[] | null;
};

function normalizeEstimate(row: EstimateQueryRow): EstimateWithItems {
  const boq = [...(row.boq ?? [])]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((item) => ({ ...item, lines: [...(item.lines ?? [])].sort((a, b) => a.sort_order - b.sort_order) }));
  return {
    ...row,
    boq,
    items: boq.flatMap((item) => item.lines),
    files: (row.files ?? []).filter((file) => !file.removed_at).sort((a, b) => (a.created_at < b.created_at ? 1 : -1)),
  };
}

/** Everything a project page needs, read through RLS as the signed-in user. */
export async function getProjectWorkspace(projectId: string, session: Session): Promise<ProjectWorkspace | null> {
  const supabase = await createClient();
  const seesExpenses = session.profile.role === "ceo" || session.profile.role === "accounting";
  // The project and everything on it in one go (D-111); RLS returns nothing if the user may not see the project.
  const [{ data: project }, estimates, purchases, progress, documents, people, expenses] = await Promise.all([
    supabase.from("projects").select("*").eq("id", projectId).maybeSingle(),
    supabase
      .from("estimates")
      .select("*, boq:estimate_boq_items(*, lines:estimate_items(*)), files:estimate_files(*)")
      .eq("project_id", projectId)
      .in("status", ["draft", "submitted", "returned", "approved"])
      .order("created_at", { ascending: false }),
    supabase.from("purchase_requests").select(REQUEST_WITH_ORDERS).eq("project_id", projectId).order("created_at", { ascending: false }),
    supabase
      .from("progress_updates")
      .select("*")
      .eq("project_id", projectId)
      .order("progress_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("project_documents")
      .select("*")
      .eq("project_id", projectId)
      .is("removed_at", null)
      .order("created_at", { ascending: false }),
    getPeople(),
    seesExpenses ? getExpenses({ projectId }) : Promise.resolve([] as ExpenseWithAllocations[]),
  ]);
  if (!project) return null;
  if (estimates.error) throw new Error(`Failed to load estimates. ${estimates.error.message}`);
  if (purchases.error) throw new Error(`Failed to load purchases. ${purchases.error.message}`);

  const estimateRows = ((estimates.data ?? []) as unknown as EstimateQueryRow[]).map(normalizeEstimate);

  return {
    project,
    approvedEstimate: estimateRows.find((estimate) => estimate.status === "approved") ?? null,
    openEstimate: estimateRows.find((estimate) => ["draft", "submitted", "returned"].includes(estimate.status)) ?? null,
    purchases: normalizeRequests((purchases.data ?? []) as RequestWithOrders[]),
    progress: progress.data ?? [],
    documents: documents.data ?? [],
    expenses,
    people,
    viewer: {
      userId: session.userId,
      role: session.profile.role,
      isEstimateEngineer: project.estimate_engineer_id === session.userId,
      isSiteEngineer: project.site_engineer_id === session.userId,
    },
  };
}
