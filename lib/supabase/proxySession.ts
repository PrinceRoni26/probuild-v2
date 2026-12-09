import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "@/types/database";
import { canAccessPath, isOpenPath, isPublicPath, ROLE_HOME, type AppRole } from "@/lib/auth/routeAccess";
import { SESSION_HEADER, encodeSessionHeader } from "@/lib/auth/sessionHeader";

function redirectTo(
  request: NextRequest,
  pathname: string,
  response: NextResponse,
  params: Record<string, string> = {},
) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
  const redirect = NextResponse.redirect(url);
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}

/** Refreshes the Supabase session and enforces the central route registry. */
export async function enforceRouteAccess(request: NextRequest) {
  // Never trust a session header sent by the browser: only this proxy sets it (D-111).
  request.headers.delete(SESSION_HEADER);
  // Open pages need no session; skip the profile lookup entirely.
  if (isOpenPath(request.nextUrl.pathname)) return NextResponse.next({ request: { headers: request.headers } });
  let response = NextResponse.next({ request });
  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const pathname = request.nextUrl.pathname;
  // getClaims verifies the access token's signature locally when the project uses asymmetric signing keys
  // (no round trip to Supabase Auth); otherwise it asks the Auth server, like getUser did (D-111).
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub ?? null;

  let role: AppRole | null = null;
  if (userId) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("id, username, full_name, role, is_active")
      .eq("id", userId)
      .maybeSingle();
    if (profile?.is_active) {
      role = profile.role;
      // Hand the verified user to the page so it does not ask Supabase again (lib/auth/session.ts).
      request.headers.set(SESSION_HEADER, encodeSessionHeader({
        userId, profile: { id: profile.id, username: profile.username, full_name: profile.full_name, role: profile.role },
      }));
      const refreshed = response;
      response = NextResponse.next({ request: { headers: request.headers } });
      refreshed.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
    } else {
      await supabase.auth.signOut();
      if (!isPublicPath(pathname)) {
        return redirectTo(request, "/auth/login", response, {
          error: profile ? "inactive" : "profile",
        });
      }
      return response;
    }
  }

  if (isPublicPath(pathname)) {
    return role ? redirectTo(request, ROLE_HOME[role], response) : response;
  }
  if (!role) {
    return redirectTo(request, "/auth/login", response, pathname === "/" ? {} : { next: pathname });
  }
  if (pathname === "/" || !canAccessPath(role, pathname)) {
    return redirectTo(request, ROLE_HOME[role], response);
  }
  return response;
}
