import type { NextRequest } from "next/server";
import { enforceRouteAccess } from "@/lib/supabase/proxySession";

export async function proxy(request: NextRequest) {
  return enforceRouteAccess(request);
}

// Runs on every page and server-action request except static assets.
// Route rules live in lib/auth/routeAccess.ts.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
