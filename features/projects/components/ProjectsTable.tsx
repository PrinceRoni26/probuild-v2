import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/app/StatusBadge";
import { EmptyState } from "@/components/app/PageHeader";
import { formatDate } from "@/lib/dates";
import { formatPesoValue } from "@/lib/money";
import { PROJECT_STATUS } from "@/features/projects/utils/projectStatus";
import type { ProjectListItem } from "@/features/projects/server/getProjects";
import { personName } from "@/features/projects/utils/people";
import type { PersonOption } from "@/types/app";

export function ProjectsTable({ projects, people }: { projects: ProjectListItem[]; people: PersonOption[] }) {
  if (projects.length === 0) {
    return <EmptyState title="No projects yet.">Projects you create or are assigned to appear here.</EmptyState>;
  }
  return (
    <>
    {/* Phones: one card per project (the table needs ~900px). */}
    <ul className="grid gap-3 md:hidden">
      {projects.map((project) => (
        <li key={project.id}>
          <Link href={`/projects/${project.id}`}
            className="grid gap-2 rounded-xl border bg-card p-4 shadow-xs transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-foreground">{project.name}</p>
                <p className="text-xs text-muted-foreground">{project.location}</p>
              </div>
              <StatusBadge {...PROJECT_STATUS[project.status]} />
            </div>
            <div className="flex items-center gap-2" aria-label={project.latestProgress === null ? "No progress yet" : `Progress ${project.latestProgress}%`}>
              <span aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, project.latestProgress ?? 0)}%` }} />
              </span>
              <span className="w-10 text-right text-xs tabular-nums">{project.latestProgress === null ? "—" : `${project.latestProgress}%`}</span>
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
              <div><dt className="text-muted-foreground">Budget</dt><dd className="font-medium tabular-nums">{formatPesoValue(project.budget_ceiling)}</dd></div>
              <div><dt className="text-muted-foreground">Schedule</dt><dd>{formatDate(project.start_date)} – {formatDate(project.end_date)}</dd></div>
              <div className="col-span-2"><dt className="sr-only">Engineers</dt>
                <dd className="text-muted-foreground">Estimate: {personName(people, project.estimate_engineer_id)} · Site: {personName(people, project.site_engineer_id)}</dd></div>
            </dl>
          </Link>
        </li>
      ))}
    </ul>
    <div className="hidden overflow-hidden rounded-xl border bg-card shadow-xs md:block">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Project</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Engineers</TableHead>
            <TableHead className="text-right">Budget ceiling</TableHead>
            <TableHead className="text-right">Progress</TableHead>
            <TableHead>Schedule</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {projects.map((project) => (
            <TableRow key={project.id}>
              <TableCell>
                <Link data-row-link href={`/projects/${project.id}`} className="font-medium text-foreground hover:text-primary hover:underline">
                  {project.name}
                </Link>
                <p className="text-xs text-muted-foreground">{project.location}</p>
              </TableCell>
              <TableCell>
                <StatusBadge {...PROJECT_STATUS[project.status]} />
              </TableCell>
              <TableCell className="text-xs">
                <p>Estimate: {personName(people, project.estimate_engineer_id)}</p>
                <p className="text-muted-foreground">Site: {personName(people, project.site_engineer_id)}</p>
              </TableCell>
              <TableCell className="text-right tabular-nums">{formatPesoValue(project.budget_ceiling)}</TableCell>
              <TableCell className="text-right">
                {project.latestProgress === null ? (
                  <span className="text-muted-foreground">—</span>
                ) : (
                  <div className="ml-auto flex w-28 items-center gap-2">
                    <div
                      className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"
                      role="progressbar"
                      aria-valuenow={project.latestProgress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${project.name} progress`}
                    >
                      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, project.latestProgress)}%` }} />
                    </div>
                    <span className="w-9 text-xs tabular-nums">{project.latestProgress}%</span>
                  </div>
                )}
              </TableCell>
              <TableCell className="text-xs text-muted-foreground">
                {formatDate(project.start_date)} – {formatDate(project.end_date)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
    </>
  );
}
