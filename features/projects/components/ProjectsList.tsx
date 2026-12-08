"use client";

import { ListPagination, ListToolbar, NoMatches, useListView } from "@/components/app/ListControls";
import { EmptyState } from "@/components/app/PageHeader";
import { ProjectsTable } from "@/features/projects/components/ProjectsTable";
import { PROJECT_STATUS } from "@/features/projects/utils/projectStatus";
import { personName } from "@/features/projects/utils/people";
import type { ProjectListItem } from "@/features/projects/server/getProjects";
import type { PersonOption } from "@/types/app";

const STATUS_LABELS = Object.fromEntries(Object.entries(PROJECT_STATUS).map(([key, meta]) => [key, meta.label]));

/** Projects table with search, filters and numbered pages (D-089). */
export function ProjectsList({ projects, people }: { projects: ProjectListItem[]; people: PersonOption[] }) {
  const view = useListView(projects, {
    search: (project) => [project.name, project.client_name, project.location].join(" "),
    filters: {
      status: { label: "Status", allLabel: "All statuses", value: (project) => project.status, labels: STATUS_LABELS, order: Object.keys(PROJECT_STATUS) },
      estimator: { label: "Estimator", allLabel: "Anyone", value: (project) => project.estimate_engineer_id ? personName(people, project.estimate_engineer_id) : null },
      site: { label: "Site engineer", allLabel: "Anyone", value: (project) => project.site_engineer_id ? personName(people, project.site_engineer_id) : null },
    },
  });
  if (projects.length === 0) return <EmptyState title="No projects yet.">Projects you create or are assigned to appear here.</EmptyState>;
  return (
    <div className="grid gap-3">
      <ListToolbar view={view} placeholder="Project, client or location" />
      {view.visible.length === 0 ? <NoMatches view={view} /> : <ProjectsTable projects={view.pages.pageItems} people={people} />}
      <ListPagination view={view} label="projects" />
    </div>
  );
}
