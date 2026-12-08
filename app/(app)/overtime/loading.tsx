import { HeaderSkeleton, StatRowSkeleton, TabContentSkeleton } from "@/components/app/PageSkeletons";

export default function Loading() {
  return (
    <>
      <HeaderSkeleton withAction />
      <StatRowSkeleton count={3} />
      <TabContentSkeleton variant="table" />
    </>
  );
}
