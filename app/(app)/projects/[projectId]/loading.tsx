import { Skeleton } from "@/components/ui/skeleton";
import { CardListSkeleton, PageSkeleton, StatRowSkeleton, TabsSkeleton } from "@/components/app/PageSkeletons";

export default function Loading() {
  return (
    <PageSkeleton label="Loading project">
      <div className="grid gap-3">
        <Skeleton className="h-4 w-24" />
        <div className="flex flex-wrap items-center gap-3">
          <Skeleton className="h-7 w-64 max-w-[70vw]" />
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
        <Skeleton className="h-4 w-80 max-w-[85vw]" />
      </div>
      <TabsSkeleton />
      <StatRowSkeleton />
      <CardListSkeleton cards={2} />
    </PageSkeleton>
  );
}
