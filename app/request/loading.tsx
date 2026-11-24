import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <main className="min-h-screen bg-background">
      <div role="status" aria-busy="true"><span className="sr-only">Loading…</span></div>
      <div className="h-32 bg-brand-deep" />
      <div className="mx-auto -mt-10 grid max-w-2xl gap-4 px-4">
        <div className="grid gap-2 rounded-xl border bg-card p-4"><Skeleton className="h-4 w-16" /><Skeleton className="h-11 w-full" /></div>
        <Skeleton className="h-12 w-full rounded-xl" />
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="grid gap-2 rounded-xl border bg-card p-4">
            <div className="flex justify-between gap-3"><Skeleton className="h-5 w-1/2" /><Skeleton className="h-11 w-24" /></div>
            <Skeleton className="h-2 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ))}
      </div>
    </main>
  );
}
