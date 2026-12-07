import { HeaderSkeleton, PageSkeleton, WorkHomeSkeleton } from "@/components/app/PageSkeletons";

// Most people opening /projects are engineers and estimators: 4 count tiles, "Your move" and
// the project cards, the same shapes as their page (D-073).
export default function Loading() {
  return (
    <PageSkeleton label="Loading projects">
      <HeaderSkeleton />
      <WorkHomeSkeleton />
    </PageSkeleton>
  );
}
