import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { formatDate, manilaToday } from "@/lib/dates";
import { PageHeader } from "@/components/app/PageHeader";
import { getPeople, getProjectList } from "@/features/projects/server/getProjects";
import { getEngineerHome } from "@/features/projects/server/getEngineerHome";
import { ProjectsTable } from "@/features/projects/components/ProjectsTable";
import { NewProjectButton } from "@/features/projects/components/NewProjectButton";
import { EngineerHome } from "@/features/projects/components/EngineerHome";

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ archived?: string; view?: string }> }) {
  const { profile, userId } = await requireRole("ceo", "engineer");
  const { archived, view } = await searchParams;
  const isCeo = profile.role === "ceo";

  // Engineers land on their work list; the plain table stays one click away.
  if (!isCeo && view !== "table") {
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

  const showArchived = archived === "1";
  const [projects, people] = await Promise.all([getProjectList({ includeArchived: showArchived }), getPeople()]);
  const base = isCeo ? "/projects" : "/projects?view=table";
  const join = base.includes("?") ? "&" : "?";

  return (
    <>
      <PageHeader
        title={isCeo ? "Projects" : "All my projects"}
        description={isCeo ? "All construction projects." : "Projects where you are the estimate or site engineer."}
        actions={
          <>
            {!isCeo ? <Link href="/projects" className="text-sm text-primary underline underline-offset-4">← My projects</Link> : null}
            <Link href={showArchived ? base : `${base}${join}archived=1`} className="text-sm text-muted-foreground hover:underline">
              {showArchived ? "Hide archived" : "Show archived"}
            </Link>
            {isCeo ? <NewProjectButton engineers={people.filter((person) => person.role === "engineer")} /> : null}
          </>
        }
      />
      <ProjectsTable projects={projects} people={people} />
    </>
  );
}
