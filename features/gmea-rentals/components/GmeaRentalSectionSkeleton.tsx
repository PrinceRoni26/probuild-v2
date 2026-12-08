import CeoPageHeroSkeleton from "@/features/gmea-legacy/components/CeoPageHeroSkeleton";
import { SkeletonBlock, SkeletonPanel } from "@/features/gmea-legacy/components/LoadingSkeleton";
import { SkeletonStats, SkeletonTable } from "@/features/gmea-legacy/components/PageSkeletonParts";
import type { RentalSection } from "@/features/gmea-rentals/utils/rentalSections";

export default function GmeaRentalSectionSkeleton({ section }: { section: RentalSection }) {
  return <main role="status" aria-busy="true" aria-label={"Loading rental " + section} className="">
    <div className="space-y-6">
      <CeoPageHeroSkeleton variant="workspace" action="none" titleWidth="w-56" />
      {section === "income" && <SkeletonStats count={6} helper className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" />}
      <SkeletonPanel className="space-y-5 p-4 sm:p-5">
        {section === "income" && <SkeletonBlock className="h-7 w-48" />}
        {section !== "equipment" && <div className="flex flex-wrap gap-2"><SkeletonBlock className="h-9 w-28" /><SkeletonBlock className="h-9 w-24" /></div>}
        <div className="flex flex-wrap gap-3"><SkeletonBlock className="h-10 w-40" /><SkeletonBlock className="h-10 w-60" /></div>
        {section !== "income" && <SkeletonStats count={3} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" />}
        <SkeletonTable columns={section === "income" ? 5 : 6} minWidth={section === "income" ? 0 : 720} />
      </SkeletonPanel>
    </div>
  </main>;
}
