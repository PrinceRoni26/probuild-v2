import type { ReactNode } from "react";
import { requireRole } from "@/lib/auth/session";
import { navItemsForRole, ROLE_LABELS } from "@/lib/auth/routeAccess";
import { AppSidebar } from "@/features/shell/components/AppSidebar";
import { getNavBadges } from "@/features/shell/server/getNavBadges";
import { ViewerRoleProvider } from "@/components/app/ViewerRole";
import { TourOverlay } from "@/features/tutorial/components/TourOverlay";
import { canEstimate } from "@/lib/auth/routeAccess";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireRole();
  // Every role, GMEA included, uses the same sidebar (D-049). GMEA pages keep their
  // old look through the `.gmea-legacy` wrapper in their own route layouts (D-043).
  const badges = await getNavBadges(session);
  const { profile } = session;
  return (
    <div className="app-shell flex min-h-screen flex-col">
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
        <ViewerRoleProvider role={profile.role}>
          <div className="mx-auto grid gap-6" style={{ gridTemplateColumns: "minmax(0,1fr)", maxWidth: "80rem" }}>{children}</div>
        </ViewerRoleProvider>
      </main>
      {/* The estimator tutorial's guided tour (D-139); renders nothing unless a lesson runs. */}
      {canEstimate(profile.role) ? <TourOverlay /> : null}
    </div>
  );
}
