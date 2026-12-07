import { CardListSkeleton, HeaderSkeleton, PageSkeleton, StatRowSkeleton } from "@/components/app/PageSkeletons";

export default function Loading() {
  return (
    <PageSkeleton label="Loading things to do">
      <HeaderSkeleton withAction />
      <StatRowSkeleton count={3} />
      <CardListSkeleton cards={3} />
    </PageSkeleton>
  );
}
