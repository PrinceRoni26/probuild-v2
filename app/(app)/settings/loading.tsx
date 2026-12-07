import { CardListSkeleton, HeaderSkeleton, PageSkeleton } from "@/components/app/PageSkeletons";

export default function Loading() {
  return (
    <PageSkeleton label="Loading settings">
      <HeaderSkeleton />
      <CardListSkeleton cards={3} />
    </PageSkeleton>
  );
}
