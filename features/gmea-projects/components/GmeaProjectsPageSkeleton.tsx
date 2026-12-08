import CeoPageHeroSkeleton from "@/features/gmea-legacy/components/CeoPageHeroSkeleton";
import { SkeletonStats } from "@/features/gmea-legacy/components/PageSkeletonParts";
import { SkeletonBlock } from "@/features/gmea-legacy/components/LoadingSkeleton";
import GmeaProjectSummarySkeleton from "@/features/gmea-projects/components/GmeaProjectSummarySkeleton";
export default function GmeaProjectsPageSkeleton() {
  return <div role="status" aria-busy="true" aria-label="Loading GMEA operation expenses" className="">
    <div className="space-y-6"><CeoPageHeroSkeleton action="button" titleWidth="w-72" />
      <div className="flex gap-2"><SkeletonBlock className="h-9 w-24" /><SkeletonBlock className="h-9 w-24" /></div>
      <SkeletonStats helper count={8} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" />
      <GmeaProjectSummarySkeleton />
    </div>
  </div>;
}
