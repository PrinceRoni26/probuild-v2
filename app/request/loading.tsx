import { Skeleton } from "@/components/ui/skeleton";
import { PublicListSkeleton } from "@/features/site-requests/components/PublicListSkeleton";

export default function Loading() {
  return (
    <main className="min-h-screen bg-background">
      <div className="h-32 bg-brand-deep" />
      <div className="mx-auto -mt-10 grid max-w-2xl gap-4 px-4">
        <div className="grid gap-3 rounded-xl border bg-card p-4"><Skeleton className="h-4 w-32" /><Skeleton className="h-12 w-full" /></div>
        <Skeleton className="h-12 w-full rounded-xl" />
        <PublicListSkeleton />
      </div>
    </main>
  );
}
