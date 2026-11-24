import { CardListSkeleton, HeaderSkeleton, PageSkeleton } from "@/components/app/PageSkeletons";

// Engineers land on a work list and the CEO on a table; cards fit both without a jarring swap.
export default function Loading() {
  return (
    <PageSkeleton label="Loading projects">
      <HeaderSkeleton withAction />
      <CardListSkeleton cards={4} />
    </PageSkeleton>
  );
}
