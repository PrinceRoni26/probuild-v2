import { CardListSkeleton, HeaderSkeleton, PageSkeleton, StatRowSkeleton, TableSkeleton } from "@/components/app/PageSkeletons";

export default function Loading() {
  return (
    <PageSkeleton label="Loading dashboard">
      <HeaderSkeleton />
      <StatRowSkeleton />
      <CardListSkeleton cards={3} />
      <TableSkeleton rows={4} columns={5} />
    </PageSkeleton>
  );
}
