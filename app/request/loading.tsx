import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <main className="min-h-screen bg-background" aria-busy="true">
      <span className="sr-only" role="status">Loading…</span>
      <div className="h-32 bg-brand-deep" />
      <div className="mx-auto -mt-10 grid max-w-xl gap-4 rounded-xl border bg-card p-6">
        {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-11 w-full" />)}
        <Skeleton className="h-12 w-full" />
      </div>
    </main>
  );
}
