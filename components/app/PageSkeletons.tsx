import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Route-level loading placeholders (loading.tsx). Shapes mirror the real pages so
 * nothing jumps when content arrives. The wrapper announces "Loading" once.
 */
export function PageSkeleton({ label = "Loading page", children }: { label?: string; children: ReactNode }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="grid gap-6">
      <span className="sr-only">{label}…</span>
      {children}
    </div>
  );
}

export function HeaderSkeleton({ withAction = false }: { withAction?: boolean }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 pb-1">
      <div className="grid gap-2">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-72 max-w-[80vw]" />
      </div>
      {withAction ? <Skeleton className="h-9 w-32" /> : null}
    </div>
  );
}

export function StatRowSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="grid gap-2 rounded-xl border bg-card p-4">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-3 w-16" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 6, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="flex gap-4 border-b bg-muted/40 px-4 py-3">
        {Array.from({ length: columns }, (_, i) => <Skeleton key={i} className="h-3 flex-1" />)}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex items-center gap-4 border-b px-4 py-3.5 last:border-b-0">
          {Array.from({ length: columns }, (_, c) => (
            <Skeleton key={c} className={c === 0 ? "h-4 flex-[2]" : "h-4 flex-1"} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function CardListSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <div className="grid gap-3">
      <Skeleton className="h-5 w-40" />
      {Array.from({ length: cards }, (_, i) => (
        <div key={i} className="grid gap-3 rounded-xl border bg-card p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="grid flex-1 gap-2">
              <Skeleton className="h-4 w-2/3 max-w-80" />
              <Skeleton className="h-3 w-1/2 max-w-60" />
            </div>
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-8 w-28" />
            <Skeleton className="h-8 w-20" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TabsSkeleton({ tabs = 6 }: { tabs?: number }) {
  return (
    <div className="flex gap-2 overflow-hidden border-b pb-2">
      {Array.from({ length: tabs }, (_, i) => <Skeleton key={i} className="h-8 w-24 shrink-0" />)}
    </div>
  );
}

/** Content area while a tab switch loads (header and tabs stay in place). */
export function TabContentSkeleton({ variant = "cards" }: { variant?: "cards" | "table" }) {
  return (
    <PageSkeleton label="Loading">
      <StatRowSkeleton />
      {variant === "table" ? <TableSkeleton rows={6} columns={5} /> : <CardListSkeleton cards={2} />}
    </PageSkeleton>
  );
}

/**
 * "My estimates" / "My projects" (D-071, D-073): 4 count tiles in a row, the "Your move" box,
 * then the project cards (2–3 columns), same sizes as the real page.
 */
export function WorkHomeSkeleton({ cards = 6, moves = 3 }: { cards?: number; moves?: number }) {
  return (
    <div className="grid gap-6">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="grid gap-2 rounded-xl border bg-card p-4">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-6 w-10" />
            <Skeleton className="h-3 w-32" />
          </div>
        ))}
      </div>
      <div className="rounded-xl border bg-card">
        <div className="border-b px-4 py-3"><Skeleton className="h-5 w-28" /></div>
        {Array.from({ length: moves }, (_, i) => (
          <div key={i} className="flex items-center gap-3 border-b px-4 py-3 last:border-b-0">
            <div className="grid flex-1 gap-1.5">
              <Skeleton className="h-4 w-1/2 max-w-72" />
              <Skeleton className="h-3 w-2/3 max-w-96" />
            </div>
            <Skeleton className="hidden h-10 w-36 sm:block" />
          </div>
        ))}
      </div>
      <div className="grid gap-3">
        <Skeleton className="h-6 w-36" />
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: cards }, (_, i) => (
            <div key={i} className="grid gap-3 rounded-xl border bg-card p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="grid flex-1 gap-1.5">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                {Array.from({ length: 3 }, (_, s) => <Skeleton key={s} className="h-1 rounded-full" />)}
              </div>
              <div className="grid gap-1.5">
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-2/3" />
              </div>
              <Skeleton className="h-1.5 w-full rounded-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** CEO Projects → Health tab (ProjectHealth): one card with title, filters and a 6-column table (phones: a list). */
export function HealthSkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <PageSkeleton label="Loading project health">
      <div className="rounded-xl border bg-card">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-3 w-72 max-w-full" />
        </div>
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
          <Skeleton className="h-10 w-full sm:w-80" />
          <Skeleton className="h-10 w-44" />
          <Skeleton className="h-10 w-44" />
        </div>
        <div className="hidden border-y bg-muted/50 px-4 py-3 lg:grid lg:grid-cols-[minmax(0,1.4fr)_7rem_28%_7rem_5rem_minmax(0,1fr)] lg:gap-4">
          {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-3 w-16" />)}
        </div>
        <div className="divide-y max-lg:border-t">
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="grid gap-2 px-4 py-3 lg:grid-cols-[minmax(0,1.4fr)_7rem_28%_7rem_5rem_minmax(0,1fr)] lg:items-center lg:gap-4">
              <div className="grid gap-1.5">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-28" />
              </div>
              <Skeleton className="hidden h-5 w-16 rounded-full lg:block" />
              <div className="grid gap-1.5">
                <Skeleton className="h-2 w-full" />
                <Skeleton className="h-2 w-full" />
              </div>
              <Skeleton className="hidden h-4 w-14 lg:block" />
              <Skeleton className="hidden h-4 w-8 lg:block" />
              <Skeleton className="h-4 w-24" />
            </div>
          ))}
        </div>
      </div>
    </PageSkeleton>
  );
}

/** CEO Projects → All projects tab (ProjectsList): search + three filters, then the table (no count tiles). */
export function ProjectListSkeleton({ rows = 10, columns = 6 }: { rows?: number; columns?: number }) {
  return (
    <PageSkeleton label="Loading projects">
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-10 w-full sm:w-80" />
          <Skeleton className="h-10 w-40" />
          <Skeleton className="h-10 w-40" />
          <Skeleton className="h-10 w-40" />
        </div>
        <TableSkeleton rows={rows} columns={columns} />
      </div>
    </PageSkeleton>
  );
}
