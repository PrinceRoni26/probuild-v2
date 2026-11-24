import { HeaderSkeleton, PageSkeleton, StatRowSkeleton, TableSkeleton } from "@/components/app/PageSkeletons";

export default function Loading() {
  return (
    <PageSkeleton label="Loading purchasing">
      <HeaderSkeleton />
      <StatRowSkeleton />
      <TableSkeleton rows={6} columns={6} />
    </PageSkeleton>
  );
}
