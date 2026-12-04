import type { BadgeTone } from "@/components/app/StatusBadge";
import type { AppRole } from "@/lib/auth/routeAccess";
import type { ProjectStatus } from "@/types/app";

export const PROJECT_STATUS: Record<ProjectStatus, { label: string; tone: BadgeTone }> = {
  planning: { label: "Planning", tone: "info" },
  active: { label: "Active", tone: "success" },
  on_hold: { label: "On hold", tone: "warning" },
  completed: { label: "Completed", tone: "neutral" },
  archived: { label: "Archived", tone: "muted" },
};

export type WorkspaceTab = "overview" | "estimate" | "purchases" | "progress" | "documents" | "costs" | "expenses";

export const TAB_LABELS: Record<WorkspaceTab, string> = {
  overview: "Overview",
  estimate: "Estimate",
  purchases: "Purchases",
  progress: "Progress",
  documents: "Documents",
  costs: "Cost tracking",
  expenses: "Expenses",
};

/**
 * Tabs shown for a project in a given status and role. Planning projects have no operations yet.
 * Accounting sees money only: purchases (PO payments), expenses and cost tracking (D-045).
 */
export function tabsForStatus(status: ProjectStatus, role: AppRole): WorkspaceTab[] {
  if (role === "accounting") return status === "planning" ? ["overview"] : ["overview", "purchases", "expenses", "costs"];
  if (status === "planning") return ["overview", "estimate", "documents"];
  const tabs: WorkspaceTab[] = ["overview", "estimate", "purchases", "progress", "documents", "costs"];
  return role === "ceo" ? [...tabs, "expenses"] : tabs;
}

export function resolveTab(requested: string | undefined, status: ProjectStatus, role: AppRole): WorkspaceTab {
  const tabs = tabsForStatus(status, role);
  return tabs.includes(requested as WorkspaceTab) ? (requested as WorkspaceTab) : "overview";
}
