import { canEstimate, ENGINEER_ROLES, isEngineerRole } from "@/lib/auth/routeAccess";
import Link from "next/link";
import { BackLink } from "@/components/app/BackLink";
import { requireRole } from "@/lib/auth/session";
import { formatDate, manilaToday } from "@/lib/dates";
import { PageHeader } from "@/components/app/PageHeader";
import { getPeople, getProjectList } from "@/features/projects/server/getProjects";
import { getEngineerHome } from "@/features/projects/server/getEngineerHome";
import { ProjectsList } from "@/features/projects/components/ProjectsList";
import { NewProjectButton } from "@/features/projects/components/NewProjectButton";
import { EngineerHome } from "@/features/projects/components/EngineerHome";
import { EstimatorHome } from "@/features/projects/components/EstimatorHome";
import { getEstimatorHome } from "@/features/projects/server/getEstimatorHome";
import { getCeoDashboard } from "@/features/dashboard/server/getCeoDashboard";
import { ProjectHealth } from "@/features/dashboard/components/ProjectHealth";
import { PendingTabsProvider, TabLink, TabPanel } from "@/components/app/PendingTabs";
import { HealthSkeleton, ProjectListSkeleton } from "@/components/app/PageSkeletons";

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ archived?: string; view?: string; tab?: string }> }) {
  const { profile, userId } = await requireRole("ceo", ...ENGINEER_ROLES, "accounting");
  const { archived, view, tab } = await searchParams;
  const isCeo = profile.role === "ceo";
  const isAccounting = profile.role === "accounting";

  // Engineers land on their work list; the plain table stays one click away.
  // Estimators get their own page: estimates to fix, finish or start (D-071).
  if (profile.role === "estimator" && view !== "table") {
    const data = await getEstimatorHome(userId);
    return (
      <>
        <PageHeader
          title="My estimates"
          description="Your estimates, and under Your move what needs you next."
          actions={
            <>
              <span className="text-sm text-muted-foreground">{formatDate(manilaToday())}</span>
              <Link href="/projects?view=table" className="text-sm text-primary underline underline-offset-4">All my projects</Link>
            </>
          }
        />
        <EstimatorHome data={data} />
      </>
    );
  }

  if (isEngineerRole(profile.role) && view !== "table") {
    const data = await getEngineerHome(userId);
    return (
      <>
        <PageHeader
          title="My projects"
          description="Your projects, and under Your move the deliveries, fixes and updates that need you."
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
    <PendingTabsProvider>
      <PageHeader
        title={isCeo || isAccounting ? "Projects" : "All my projects"}
        description={isCeo ? "All construction projects."
          : isAccounting ? "Open a project for its expenses, PO payments and cost tracking."
          : "Projects where you are the estimate or site engineer."}
        actions={
          <>
            {isEngineerRole(profile.role) ? <BackLink href="/projects">My projects</BackLink> : null}
            <Link href={showArchived ? base : `${base}${join}archived=1`} className="text-sm text-muted-foreground hover:underline">
              {showArchived ? "Hide archived" : "Show archived"}
            </Link>
            {isCeo ? <NewProjectButton engineers={people.filter((person) => canEstimate(person.role))} /> : null}
          </>
        }
      />
      {isCeo ? (
        <nav aria-label="Project views" className="flex w-fit gap-1 rounded-lg bg-muted p-1">
          {[["list", "All projects", "/projects"], ["health", "Health", "/projects?tab=health"]].map(([key, label, href]) => (
            <TabLink key={key} href={href} active={(key === "health") === showHealth}
              className="flex min-h-10 items-center rounded-md px-4 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              activeClassName="bg-card text-foreground shadow-xs" inactiveClassName="text-muted-foreground hover:text-foreground">
              {label}
            </TabLink>
          ))}
        </nav>
      ) : null}
      <TabPanel currentHref={showHealth ? "/projects?tab=health" : "/projects"} fallback={<ProjectListSkeleton />}
        fallbacks={{ "/projects?tab=health": <HealthSkeleton /> }}>
        {showHealth && dashboard ? <ProjectHealth rows={dashboard.health} /> : (
          <>
            <ProjectsList projects={projects} people={people} />
          </>
        )}
      </TabPanel>
    </PendingTabsProvider>
  );
}
