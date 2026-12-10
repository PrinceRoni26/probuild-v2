import { ESTIMATOR_ROLES } from "@/lib/auth/routeAccess";
import { requireRole } from "@/lib/auth/session";
import { PageHeader } from "@/components/app/PageHeader";
import { getPracticeProject } from "@/features/tutorial/server/getPracticeProject";
import { TutorialHome } from "@/features/tutorial/components/TutorialHome";

export default async function TutorialPage() {
  const { userId } = await requireRole(...ESTIMATOR_ROLES);
  const practice = await getPracticeProject(userId);
  return (
    <>
      <PageHeader
        title="Tutorial"
        description="Learn the estimate step by step on a practice project, with where each step was in the Excel quotation."
      />
      <TutorialHome practice={practice} />
    </>
  );
}
