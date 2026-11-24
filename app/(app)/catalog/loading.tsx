import { HeaderSkeleton, PageSkeleton, TableSkeleton } from "@/components/app/PageSkeletons";

export default function Loading() {
  return (
    <PageSkeleton label="Loading catalog">
      <HeaderSkeleton withAction />
      <TableSkeleton rows={8} columns={5} />
    </PageSkeleton>
  );
}
