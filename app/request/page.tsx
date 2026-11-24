import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { manilaToday } from "@/lib/dates";
import { getPublicProjects, getPublicSnapshot, getPublicSuggestions } from "@/features/site-requests/server/getPublicSite";
import { buildPublicPlan, buildTracker } from "@/features/site-requests/utils/publicSite";
import { PublicSiteShell } from "@/features/site-requests/components/PublicSiteShell";

export const metadata: Metadata = { title: "Site materials" };

const UUID = /^[0-9a-f-]{36}$/i;

/** Public, no sign-in (D-035). Registered in OPEN_PATHS in lib/auth/routeAccess.ts. */
export default async function SiteRequestPage({ searchParams }: { searchParams: Promise<{ project?: string; tab?: string }> }) {
  const { project, tab } = await searchParams;
  const today = manilaToday();
  const [projects, snapshot, suggestions] = await Promise.all([
    getPublicProjects(),
    project && UUID.test(project) ? getPublicSnapshot(project) : Promise.resolve(null),
    getPublicSuggestions(),
  ]);

  return (
    <main className="min-h-screen bg-background">
      <header className="bg-gradient-to-br from-brand-deep via-[#135a60] to-primary px-4 pt-6 pb-16 text-white">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <Link href="/auth/login" aria-label="Prodisenyo ProBuild — sign in">
            <Image src="/brand/mark-white.png" alt="" width={110} height={80} className="h-10 w-auto" priority />
          </Link>
          <div>
            <h1 className="font-heading text-xl font-semibold">Site materials</h1>
            <p className="text-sm text-white/80">Request materials and track them. No login needed.</p>
          </div>
        </div>
      </header>
      <div className="mx-auto -mt-10 max-w-2xl px-4 pb-10">
        <PublicSiteShell
          key={snapshot?.project.id ?? "none"}
          projects={projects}
          projectId={snapshot?.project.id ?? null}
          initialTab={tab === "status" ? "status" : "plan"}
          suggestions={suggestions}
          plan={snapshot ? buildPublicPlan(snapshot, today) : []}
          tracker={snapshot ? buildTracker(snapshot) : []}
          today={today}
        />
        <p className="mt-6 text-center text-xs text-muted-foreground">
          Have an account? <Link href="/auth/login" className="text-primary underline underline-offset-4">Sign in</Link>
        </p>
      </div>
    </main>
  );
}
