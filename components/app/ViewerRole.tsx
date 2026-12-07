"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { AppRole } from "@/lib/auth/routeAccess";

/**
 * The signed-in role, for client pieces that only change how something looks
 * (e.g. which loading skeleton to show). Never used for access checks.
 */
const ViewerRoleContext = createContext<AppRole | null>(null);

export function ViewerRoleProvider({ role, children }: { role: AppRole; children: ReactNode }) {
  return <ViewerRoleContext.Provider value={role}>{children}</ViewerRoleContext.Provider>;
}

/**
 * Picks a loading skeleton by role without waiting on the server, so loading.tsx can stay
 * synchronous (an async loading.tsx shows nothing until it resolves).
 */
export function RoleSkeleton({ ceo, other }: { ceo: ReactNode; other: ReactNode }) {
  return <>{useContext(ViewerRoleContext) === "ceo" ? ceo : other}</>;
}
