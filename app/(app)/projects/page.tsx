import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { PageHeader } from "@/components/app/PageHeader";
import { getPeople, getProjectList } from "@/features/projects/server/getProjects";
import { ProjectsTable } from "@/features/projects/components/ProjectsTable";
import { NewProjectButton } from "@/features/projects/components/NewProjectButton";

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ archived?: string }> }) {
  const { profile } = await requireRole("ceo", "engineer");
  const { archived } = await searchParams;
  const showArchived = archived === "1";
  const [projects, people] = await Promise.all([getProjectList({ includeArchived: showArchived }), getPeople()]);
  const isCeo = profile.role === "ceo";

  return (
    <>
      <PageHeader
        title="Projects"
        description={isCeo ? "All construction projects." : "Projects where you are the estimate or site engineer."}
        actions={
          <>
            <Link href={showArchived ? "/projects" : "/projects?archived=1"} className="text-sm text-muted-foreground hover:underline">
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
