import { Skeleton } from "@/components/ui/skeleton";

/** Shown while a site's materials or requests load (project switch, refresh, first load). */
export function PublicListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div role="status" aria-busy="true" className="grid gap-3">
      <span className="sr-only">Loading…</span>
      <Skeleton className="h-12 w-full rounded-xl" />
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="border-b bg-muted/50 px-4 py-2.5"><Skeleton className="h-3 w-40" /></div>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex min-h-14 items-center gap-3 border-b px-4 py-3 last:border-b-0">
            <div className="grid flex-1 gap-1.5"><Skeleton className="h-4 w-3/5" /><Skeleton className="h-3 w-24" /></div>
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
