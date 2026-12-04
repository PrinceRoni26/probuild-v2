import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { formatDate, manilaToday } from "@/lib/dates";
import { PageHeader } from "@/components/app/PageHeader";
import { getPeople, getProjectList } from "@/features/projects/server/getProjects";
import { getEngineerHome } from "@/features/projects/server/getEngineerHome";
import { ProjectsTable } from "@/features/projects/components/ProjectsTable";
import { NewProjectButton } from "@/features/projects/components/NewProjectButton";
import { EngineerHome } from "@/features/projects/components/EngineerHome";
import { getCeoDashboard } from "@/features/dashboard/server/getCeoDashboard";
import { ProjectHealth } from "@/features/dashboard/components/ProjectHealth";
import { cn } from "@/lib/utils";

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ archived?: string; view?: string; tab?: string }> }) {
  const { profile, userId } = await requireRole("ceo", "engineer", "accounting");
  const { archived, view, tab } = await searchParams;
  const isCeo = profile.role === "ceo";
  const isAccounting = profile.role === "accounting";

  // Engineers land on their work list; the plain table stays one click away.
  if (profile.role === "engineer" && view !== "table") {
    const data = await getEngineerHome(userId);
    return (
      <>
        <PageHeader
          title="My projects"
          description="Site work first: deliveries to record, requests to fix, updates to post."
          actions={
            <>
              <span className="text-sm text-muted-foreground">{formatDate(manilaToday())}</span>
              <Link href="/projects?view=table" className="text-sm text-primary underline underline-offset-4">All my projects</Link>
            </>
          }
        />
        <EngineerHome data={data} />
      </>
    );
  }

  const showHealth = isCeo && tab === "health";
  const showArchived = archived === "1";
  const [projects, people, dashboard] = await Promise.all([
    getProjectList({ includeArchived: showArchived }),
    getPeople(),
    showHealth ? getCeoDashboard() : Promise.resolve(null),
  ]);
  const base = isCeo || isAccounting ? "/projects" : "/projects?view=table";
  const join = base.includes("?") ? "&" : "?";

  return (
    <>
      <PageHeader
        title={isCeo || isAccounting ? "Projects" : "All my projects"}
        description={isCeo ? "All construction projects."
          : isAccounting ? "Open a project for its expenses, PO payments and cost tracking."
          : "Projects where you are the estimate or site engineer."}
        actions={
          <>
            {profile.role === "engineer" ? <Link href="/projects" className="text-sm text-primary underline underline-offset-4">← My projects</Link> : null}
            <Link href={showArchived ? base : `${base}${join}archived=1`} className="text-sm text-muted-foreground hover:underline">
              {showArchived ? "Hide archived" : "Show archived"}
            </Link>
            {isCeo ? <NewProjectButton engineers={people.filter((person) => person.role === "engineer")} /> : null}
          </>
        }
      />
      {isCeo ? (
        <nav aria-label="Project views" className="flex w-fit gap-1 rounded-lg bg-muted p-1">
          {[["list", "All projects", "/projects"], ["health", "Health", "/projects?tab=health"]].map(([key, label, href]) => {
            const active = (key === "health") === showHealth;
            return (
              <Link key={key} href={href} aria-current={active ? "page" : undefined}
                className={cn("flex min-h-10 items-center rounded-md px-4 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  active ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}>
                {label}
              </Link>
            );
          })}
        </nav>
      ) : null}
      {showHealth && dashboard ? <ProjectHealth rows={dashboard.health} /> : <ProjectsTable projects={projects} people={people} />}
    </>
  );
}
