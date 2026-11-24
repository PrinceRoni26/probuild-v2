import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { manilaToday } from "@/lib/dates";
import { getPublicProjects } from "@/features/site-requests/server/getSiteRequests";
import { SiteRequestForm } from "@/features/site-requests/components/SiteRequestForm";

export const metadata: Metadata = { title: "Request materials" };

/** Public, no sign-in (D-034). Registered in OPEN_PATHS in lib/auth/routeAccess.ts. */
export default async function SiteRequestPage() {
  const projects = await getPublicProjects();
  return (
    <main className="min-h-screen bg-background">
      <header className="bg-gradient-to-br from-brand-deep via-[#135a60] to-primary px-4 pt-6 pb-16 text-white">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <Link href="/auth/login" aria-label="Prodisenyo ProBuild — sign in">
            <Image src="/brand/mark-white.png" alt="" width={110} height={80} className="h-10 w-auto" priority />
          </Link>
          <div>
            <h1 className="font-heading text-xl font-semibold">Request materials</h1>
            <p className="text-sm text-white/80">No login needed. Your site engineer checks it first.</p>
          </div>
        </div>
      </header>
      <div className="mx-auto -mt-10 max-w-xl px-4 pb-10">
        <SiteRequestForm projects={projects} today={manilaToday()} />
      </div>
    </main>
  );
}
