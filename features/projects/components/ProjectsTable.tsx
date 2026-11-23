import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/app/StatusBadge";
import { EmptyState } from "@/components/app/PageHeader";
import { formatDate } from "@/lib/dates";
import { formatPesoValue } from "@/lib/money";
import { PROJECT_STATUS } from "@/features/projects/utils/projectStatus";
import { personName, type ProjectListItem } from "@/features/projects/server/getProjects";
import type { PersonOption } from "@/types/app";

export function ProjectsTable({ projects, people }: { projects: ProjectListItem[]; people: PersonOption[] }) {
  if (projects.length === 0) {
    return <EmptyState title="No projects yet.">Projects you create or are assigned to appear here.</EmptyState>;
  }
  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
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
                <Link href={`/projects/${project.id}`} className="font-medium text-foreground hover:text-primary hover:underline">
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
  );
}
