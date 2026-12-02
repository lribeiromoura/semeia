import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { sanitizeNextPath } from "@/lib/domain/validators";

const PUBLIC_PATHS = [
  "/login",
  "/auth/callback",
  "/invite",
  "/privacidade",
  "/manifest.webmanifest",
];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function isConfiguredAdminEmail(email: string | undefined): boolean {
  if (!email) return false;
  const raw = process.env.PLATFORM_ADMIN_EMAILS ?? "";
  const normalized = email.trim().toLowerCase();
  return raw
    .split(/[\s,;]+/)
    .map((e) => e.trim().toLowerCase())
    .includes(normalized);
}

export async function middleware(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.next();
  }

  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(
        cookiesToSet: { name: string; value: string; options?: CookieOptions }[]
      ) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname, search } = request.nextUrl;

  // Let API routes handle their own 401/403 JSON responses
  if (pathname.startsWith("/api/")) {
    return supabaseResponse;
  }

  if (!user && !isPublicPath(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    const nextTarget = sanitizeNextPath(`${pathname}${search}`);
    if (nextTarget && nextTarget !== "/") {
      loginUrl.searchParams.set("next", nextTarget);
    }
    return NextResponse.redirect(loginUrl);
  }

  if (user) {
    const { data: access } = await supabase
      .from("account_access")
      .select("approval_status, is_platform_admin")
      .eq("user_id", user.id)
      .maybeSingle();

    const envAdmin = isConfiguredAdminEmail(user.email);
    const isApproved = access?.approval_status === "approved" || envAdmin;
    const isPlatformAdmin = Boolean(access?.is_platform_admin) || envAdmin;

    const allowedWhenUnapproved =
      pathname === "/aguardando-aprovacao" ||
      pathname === "/privacidade" ||
      pathname.startsWith("/auth/callback");

    if (!isApproved && !allowedWhenUnapproved) {
      const waitUrl = request.nextUrl.clone();
      waitUrl.pathname = "/aguardando-aprovacao";
      waitUrl.search = "";
      return NextResponse.redirect(waitUrl);
    }

    if (isApproved && pathname === "/aguardando-aprovacao") {
      const homeUrl = request.nextUrl.clone();
      homeUrl.pathname = "/";
      homeUrl.search = "";
      return NextResponse.redirect(homeUrl);
    }

    if (pathname.startsWith("/admin") && !isPlatformAdmin) {
      const homeUrl = request.nextUrl.clone();
      homeUrl.pathname = "/";
      homeUrl.search = "";
      return NextResponse.redirect(homeUrl);
    }

    if (isApproved && pathname === "/login") {
      const safeNext = sanitizeNextPath(request.nextUrl.searchParams.get("next"));
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = safeNext.split("?")[0];
      redirectUrl.search = safeNext.includes("?")
        ? safeNext.slice(safeNext.indexOf("?"))
        : "";
      return NextResponse.redirect(redirectUrl);
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons/.*|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
