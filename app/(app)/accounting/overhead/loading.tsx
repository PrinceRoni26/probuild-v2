import { HeaderSkeleton, PageSkeleton, StatRowSkeleton, TableSkeleton } from "@/components/app/PageSkeletons";

export default function Loading() {
  return (
    <PageSkeleton label="Loading operating expenses">
      <HeaderSkeleton withAction />
      <StatRowSkeleton />
      <TableSkeleton rows={6} columns={5} />
    </PageSkeleton>
  );
}
