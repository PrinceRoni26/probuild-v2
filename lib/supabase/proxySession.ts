import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "@/types/database";
import { canAccessPath, isOpenPath, isPublicPath, ROLE_HOME, type AppRole } from "@/lib/auth/routeAccess";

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
  // Open pages need no session; skip the profile lookup entirely.
  if (isOpenPath(request.nextUrl.pathname)) return NextResponse.next({ request });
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
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let role: AppRole | null = null;
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, is_active")
      .eq("id", user.id)
      .maybeSingle();
    if (profile?.is_active) {
      role = profile.role;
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
