import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { sanitizeNextPath } from "@/lib/domain/validators";
import {
  ACCESS_CONTEXT_COOKIE_NAME,
  createAccessContextCookieValue,
  getAccessContextCookieOptions,
  getExpiredAccessContextCookieOptions,
  verifyAccessContextCookieByToken,
} from "@/lib/security/access-cookie";

const PUBLIC_PATHS = [
  "/login",
  "/auth/callback",
  "/invite",
  "/privacidade",
  "/manifest.webmanifest",
];

// Refresh JWT via getClaims() when access_token expires within 60 seconds
const TOKEN_REFRESH_LEAD_SECONDS = 60;

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function requiresLiveAccessCheck(pathname: string): boolean {
  return (
    pathname === "/aguardando-aprovacao" ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/")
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

  const { pathname, search } = request.nextUrl;

  // Let API routes handle their own live auth/approval 401/403 JSON responses
  if (pathname.startsWith("/api/")) {
    try {
      await supabase.auth.getClaims();
    } catch {
      // Allow route handler to return structured JSON error
    }
    return supabaseResponse;
  }

  const hadAccessCookie = request.cookies.has(ACCESS_CONTEXT_COOKIE_NAME);
  const existingCookie = request.cookies.get(ACCESS_CONTEXT_COOKIE_NAME)?.value;

  // Fast path: verify short-lived HMAC-signed access cookie bound to SHA-256(access_token).
  // Only reads session.access_token and session.expires_at (never trusts session.user).
  const {
    data: { session: initialSession },
  } = await supabase.auth.getSession();

  const nowSeconds = Math.floor(Date.now() / 1000);
  const tokenIsFresh =
    Boolean(initialSession?.access_token) &&
    typeof initialSession?.expires_at === "number" &&
    initialSession.expires_at > nowSeconds + TOKEN_REFRESH_LEAD_SECONDS;

  if (tokenIsFresh && existingCookie && !requiresLiveAccessCheck(pathname)) {
    const verifiedFast = await verifyAccessContextCookieByToken(
      existingCookie,
      initialSession!.access_token,
      nowSeconds
    );

    if (verifiedFast && verifiedFast.st === "approved") {
      if (pathname === "/login") {
        const safeNext = sanitizeNextPath(
          request.nextUrl.searchParams.get("next")
        );
        const redirectUrl = request.nextUrl.clone();
        redirectUrl.pathname = safeNext.split("?")[0];
        redirectUrl.search = safeNext.includes("?")
          ? safeNext.slice(safeNext.indexOf("?"))
          : "";
        return NextResponse.redirect(redirectUrl);
      }

      return supabaseResponse;
    }
  }

  // Slow/live path: cryptographically verify JWT via getClaims() (and refresh if expiring)
  let userId: string | null = null;
  let userEmail: string | undefined;
  try {
    const { data: claimsData } = await supabase.auth.getClaims();
    userId = claimsData?.claims?.sub ?? null;
    userEmail =
      typeof claimsData?.claims?.email === "string"
        ? claimsData.claims.email
        : undefined;
  } catch {
    userId = null;
  }

  if (!userId) {
    if (!isPublicPath(pathname)) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      const nextTarget = sanitizeNextPath(`${pathname}${search}`);
      if (nextTarget && nextTarget !== "/") {
        loginUrl.searchParams.set("next", nextTarget);
      }
      const redirectResp = NextResponse.redirect(loginUrl);
      if (hadAccessCookie) {
        redirectResp.cookies.set(
          ACCESS_CONTEXT_COOKIE_NAME,
          "",
          getExpiredAccessContextCookieOptions()
        );
      }
      return redirectResp;
    }

    if (hadAccessCookie) {
      supabaseResponse.cookies.set(
        ACCESS_CONTEXT_COOKIE_NAME,
        "",
        getExpiredAccessContextCookieOptions()
      );
    }
    return supabaseResponse;
  }

  const envAdmin = isConfiguredAdminEmail(userEmail);
  const { data: access } = await supabase
    .from("account_access")
    .select("approval_status, is_platform_admin")
    .eq("user_id", userId)
    .maybeSingle();

  const isApproved = access?.approval_status === "approved" || envAdmin;
  const isPlatformAdmin = Boolean(access?.is_platform_admin) || envAdmin;

  let mintedAccessCookie: string | null = null;
  let shouldClearAccessCookie = false;

  if (isApproved) {
    // Read latest access_token (in case getClaims() just refreshed it)
    const {
      data: { session: verifiedSession },
    } = await supabase.auth.getSession();
    const verifiedToken =
      verifiedSession?.access_token ?? initialSession?.access_token ?? "";
    if (verifiedToken) {
      mintedAccessCookie = await createAccessContextCookieValue({
        userId,
        email: userEmail ?? "",
        accessToken: verifiedToken,
        isPlatformAdmin,
      });
    }
  } else if (hadAccessCookie) {
    shouldClearAccessCookie = true;
  }

  const allowedWhenUnapproved =
    pathname === "/aguardando-aprovacao" ||
    pathname === "/privacidade" ||
    pathname.startsWith("/invite/") ||
    pathname.startsWith("/auth/callback");

  if (!isApproved && !allowedWhenUnapproved) {
    const waitUrl = request.nextUrl.clone();
    waitUrl.pathname = "/aguardando-aprovacao";
    waitUrl.search = "";
    const redirectResp = NextResponse.redirect(waitUrl);
    if (shouldClearAccessCookie || hadAccessCookie) {
      redirectResp.cookies.set(
        ACCESS_CONTEXT_COOKIE_NAME,
        "",
        getExpiredAccessContextCookieOptions()
      );
    }
    return redirectResp;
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
    const redirectResp = NextResponse.redirect(redirectUrl);
    if (mintedAccessCookie) {
      redirectResp.cookies.set(
        ACCESS_CONTEXT_COOKIE_NAME,
        mintedAccessCookie,
        getAccessContextCookieOptions()
      );
    }
    return redirectResp;
  }

  if (mintedAccessCookie) {
    // Propagate newly signed cookie both to downstream Server Components and browser
    request.cookies.set(ACCESS_CONTEXT_COOKIE_NAME, mintedAccessCookie);
    const previousSetCookies = supabaseResponse.cookies.getAll();
    supabaseResponse = NextResponse.next({ request });
    for (const c of previousSetCookies) {
      supabaseResponse.cookies.set(c);
    }
    supabaseResponse.cookies.set(
      ACCESS_CONTEXT_COOKIE_NAME,
      mintedAccessCookie,
      getAccessContextCookieOptions()
    );
  } else if (shouldClearAccessCookie) {
    supabaseResponse.cookies.set(
      ACCESS_CONTEXT_COOKIE_NAME,
      "",
      getExpiredAccessContextCookieOptions()
    );
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons/.*|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
