import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isOffline } from "@/lib/appEnv";
import { isDemo, SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/env";

const APP_PATHS = ["/dashboard", "/journal", "/trades", "/reports", "/insights", "/what-if", "/import", "/playbooks", "/risk", "/settings", "/welcome", "/reset-password", "/support-inbox"];

/** Refreshes the Supabase session cookie on each request and sends signed-out visitors of app pages to sign in. */
export async function proxy(request: NextRequest) {
  // Before launch, production shows only the coming-soon page: no sign-in, sign-up or app pages.
  if (isOffline) {
    const path = request.nextUrl.pathname;
    if (path === "/coming-soon" || path === "/robots.txt" || path === "/manifest.webmanifest") return NextResponse.next();
    const url = request.nextUrl.clone();
    url.pathname = "/coming-soon";
    url.search = "";
    return NextResponse.rewrite(url, { headers: { "X-Robots-Tag": "noindex" } });
  }
  if (request.nextUrl.pathname === "/coming-soon") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }
  if (isDemo) return NextResponse.next();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  const path = request.nextUrl.pathname;
  if (!data?.claims && APP_PATHS.some((p) => path === p || path.startsWith(p + "/"))) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  // Signed-in visitors don't need the sign-in page.
  if (data?.claims && path === "/login") {
    const url = request.nextUrl.clone();
    const next = url.searchParams.get("next");
    url.pathname = next && next.startsWith("/") && !next.startsWith("//") ? next.split("?")[0] : "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
