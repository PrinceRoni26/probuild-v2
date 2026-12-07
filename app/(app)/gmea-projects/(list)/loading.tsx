import { RoleSkeleton } from "@/components/app/ViewerRole";
import GmeaProjectsPageSkeleton from "@/features/gmea-projects/components/GmeaProjectsPageSkeleton";
import CeoGmeaProjectsSkeleton from "@/features/gmea-projects/components/CeoGmeaProjectsSkeleton";

export default function Loading() {
  return <RoleSkeleton ceo={<CeoGmeaProjectsSkeleton />} other={<GmeaProjectsPageSkeleton />} />;
}
