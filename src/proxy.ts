import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Refreshes the Supabase session cookie on page navigations, so Server
 * Components always see a valid session. Skips static files, API routes and
 * the demo app.
 */
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return NextResponse.next({ request });

  // Only bother when an auth cookie exists: anonymous visitors (most of them) skip the round trip.
  if (!request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        // Responses that set auth cookies must never be cached and served to someone else.
        for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
      },
    },
  });

  const { data } = await supabase.auth.getClaims();

  // Signed-in users skip the marketing page and sign-in screen and land on their dashboard.
  const path = request.nextUrl.pathname;
  if (data?.claims && (path === "/" || path === "/login")) {
    const next = request.nextUrl.searchParams.get("next");
    const safeNext = path === "/login" && next && /^\/(?![/\\])/.test(next) ? next : "/dashboard";
    const redirect = NextResponse.redirect(new URL(safeNext, request.url));
    // Keep any refreshed session cookies and no-cache headers set above.
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    response.headers.forEach((value, key) => {
      if (key.toLowerCase() === "cache-control" || key.toLowerCase() === "expires" || key.toLowerCase() === "pragma") {
        redirect.headers.set(key, value);
      }
    });
    return redirect;
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!api|demo|ingest|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};
