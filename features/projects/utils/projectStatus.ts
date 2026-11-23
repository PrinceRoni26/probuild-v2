import type { BadgeTone } from "@/components/app/StatusBadge";
import type { ProjectStatus } from "@/types/app";

export const PROJECT_STATUS: Record<ProjectStatus, { label: string; tone: BadgeTone }> = {
  planning: { label: "Planning", tone: "info" },
  active: { label: "Active", tone: "success" },
  on_hold: { label: "On hold", tone: "warning" },
  completed: { label: "Completed", tone: "neutral" },
  archived: { label: "Archived", tone: "muted" },
};

export type WorkspaceTab = "overview" | "estimate" | "purchases" | "progress" | "documents" | "costs";

export const TAB_LABELS: Record<WorkspaceTab, string> = {
  overview: "Overview",
  estimate: "Estimate",
  purchases: "Purchases",
  progress: "Progress",
  documents: "Documents",
  costs: "Cost tracking",
};

/** Tabs shown for a project in a given status. Planning projects have no operations yet. */
export function tabsForStatus(status: ProjectStatus): WorkspaceTab[] {
  if (status === "planning") return ["overview", "estimate", "documents"];
  return ["overview", "estimate", "purchases", "progress", "documents", "costs"];
}

export function resolveTab(requested: string | undefined, status: ProjectStatus): WorkspaceTab {
  const tabs = tabsForStatus(status);
  return tabs.includes(requested as WorkspaceTab) ? (requested as WorkspaceTab) : "overview";
}
