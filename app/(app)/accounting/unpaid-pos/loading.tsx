import { HeaderSkeleton, PageSkeleton, StatRowSkeleton, TableSkeleton } from "@/components/app/PageSkeletons";

export default function Loading() {
  return (
    <PageSkeleton label="Loading unpaid POs">
      <HeaderSkeleton />
      <StatRowSkeleton count={3} />
      <TableSkeleton rows={6} columns={5} />
    </PageSkeleton>
  );
}
