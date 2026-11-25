import type { ReactNode } from "react";
import { requireRole } from "@/lib/auth/session";
import { navItemsForRole, ROLE_LABELS } from "@/lib/auth/routeAccess";
import { AppSidebar } from "@/features/shell/components/AppSidebar";
import { getNavBadges } from "@/features/shell/server/getNavBadges";
import GmeaShell from "@/features/gmea-legacy/shell/GmeaShell";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireRole();
  // The GMEA account keeps the old ProBuild frame (D-043).
  if (session.profile.role === "gmea") {
    return <GmeaShell profile={session.profile}>{children}</GmeaShell>;
  }
  const badges = await getNavBadges(session);
  const { profile } = session;
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-md focus:bg-card focus:px-3 focus:py-2">
        Skip to content
      </a>
      <AppSidebar
        items={navItemsForRole(profile.role)}
        badges={badges}
        fullName={profile.full_name}
        roleLabel={ROLE_LABELS[profile.role]}
        userId={session.userId}
      />
      <main id="main" className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">
        <div className="mx-auto grid max-w-7xl gap-6">{children}</div>
      </main>
    </div>
  );
}
