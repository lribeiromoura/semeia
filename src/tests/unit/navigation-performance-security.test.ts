import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  ACCESS_CONTEXT_COOKIE_NAME,
  createAccessContextCookieValue,
} from "@/lib/security/access-cookie";
import { isNavRouteActive } from "@/components/layout/NavigationProvider";

const mockSignOut = vi.fn(async () => ({ error: null }));
const mockGetSession = vi.fn();
const mockGetClaims = vi.fn();
const mockMaybeSingle = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      signOut: mockSignOut,
    },
  })),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: {
      getSession: mockGetSession,
      getClaims: mockGetClaims,
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: mockMaybeSingle,
        })),
      })),
    })),
  })),
}));

import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { middleware } from "@/middleware";

describe("navigation active matching, logout cleanup, and middleware fast-path", () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const originalSecret = process.env.ACCESS_COOKIE_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
    process.env.ACCESS_COOKIE_SECRET = "middleware-test-secret-32bytes-key!";
  });

  afterEach(() => {
    if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    if (originalKey === undefined)
      delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalKey;
    if (originalSecret === undefined) delete process.env.ACCESS_COOKIE_SECRET;
    else process.env.ACCESS_COOKIE_SECRET = originalSecret;
  });

  it("matches primary routes and nested routes accurately", () => {
    expect(isNavRouteActive("/", "/")).toBe(true);
    expect(isNavRouteActive("/desafios", "/")).toBe(false);
    expect(isNavRouteActive("/desafios/123", "/desafios")).toBe(true);
    expect(isNavRouteActive("/biblia/43/1", "/biblia")).toBe(true);
    expect(isNavRouteActive("/perfil", "/perfil")).toBe(true);
    expect(isNavRouteActive("/desafios-extra", "/desafios")).toBe(false);
  });

  it("POST /api/auth/logout signs out and expires semeia_access_ctx even if signOut fails", async () => {
    mockSignOut.mockRejectedValueOnce(new Error("already expired"));

    const res = await logoutPost();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ signedOut: true });
    expect(mockSignOut).toHaveBeenCalledTimes(1);

    const cookie = res.cookies.get(ACCESS_CONTEXT_COOKIE_NAME);
    expect(cookie?.value).toBe("");
    expect(cookie?.maxAge).toBe(0);
    expect(cookie?.httpOnly).toBe(true);
  });

  it("middleware redirects unauthenticated users and clears forged semeia_access_ctx", async () => {
    mockGetSession.mockResolvedValue({ data: { session: null } });
    mockGetClaims.mockResolvedValue({ data: null, error: null });

    const req = new NextRequest("http://localhost:3000/desafios", {
      headers: {
        cookie: `${ACCESS_CONTEXT_COOKIE_NAME}=forged.cookie`,
      },
    });

    const res = await middleware(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost:3000/login?next=%2Fdesafios"
    );
    const cleared = res.cookies.get(ACCESS_CONTEXT_COOKIE_NAME);
    expect(cleared?.value).toBe("");
    expect(cleared?.maxAge).toBe(0);
  });

  it("middleware takes 0-DB fast-path on valid token-bound cookie for tab switches", async () => {
    const userId = "11111111-1111-4111-8111-111111111111";
    const accessToken = "valid.jwt.token-123";
    const validCookie = await createAccessContextCookieValue({
      userId,
      email: "friend@example.com",
      accessToken,
      isPlatformAdmin: false,
    });

    mockGetSession.mockResolvedValue({
      data: {
        session: {
          access_token: accessToken,
          expires_at: Math.floor(Date.now() / 1000) + 1800,
        },
      },
    });

    const req = new NextRequest("http://localhost:3000/desafios", {
      headers: {
        cookie: `${ACCESS_CONTEXT_COOKIE_NAME}=${validCookie}`,
      },
    });

    const res = await middleware(req);
    expect(res.status).toBe(200);
    expect(mockGetClaims).not.toHaveBeenCalled();
    expect(mockMaybeSingle).not.toHaveBeenCalled();
  });

  it("middleware always enforces live DB check on /admin/aprovacoes and blocks non-admins", async () => {
    const userId = "11111111-1111-4111-8111-111111111111";
    const accessToken = "valid.jwt.token-123";
    const validCookie = await createAccessContextCookieValue({
      userId,
      email: "friend@example.com",
      accessToken,
      isPlatformAdmin: false,
    });

    mockGetSession.mockResolvedValue({
      data: {
        session: {
          access_token: accessToken,
          expires_at: Math.floor(Date.now() / 1000) + 1800,
        },
      },
    });
    mockGetClaims.mockResolvedValue({
      data: { claims: { sub: userId, email: "friend@example.com" } },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({
      data: { approval_status: "approved", is_platform_admin: false },
    });

    const req = new NextRequest("http://localhost:3000/admin/aprovacoes", {
      headers: {
        cookie: `${ACCESS_CONTEXT_COOKIE_NAME}=${validCookie}`,
      },
    });

    const res = await middleware(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/");
    expect(mockGetClaims).toHaveBeenCalledTimes(1);
    expect(mockMaybeSingle).toHaveBeenCalledTimes(1);
  });

  it("middleware blocks revoked user when cookie expires and clears semeia_access_ctx", async () => {
    const userId = "11111111-1111-4111-8111-111111111111";
    const accessToken = "valid.jwt.token-123";
    const expiredCookie = await createAccessContextCookieValue({
      userId,
      email: "revoked@example.com",
      accessToken,
      isPlatformAdmin: false,
      nowSeconds: Math.floor(Date.now() / 1000) - 120,
    });

    mockGetSession.mockResolvedValue({
      data: {
        session: {
          access_token: accessToken,
          expires_at: Math.floor(Date.now() / 1000) + 1800,
        },
      },
    });
    mockGetClaims.mockResolvedValue({
      data: { claims: { sub: userId, email: "revoked@example.com" } },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({
      data: { approval_status: "blocked", is_platform_admin: false },
    });

    const req = new NextRequest("http://localhost:3000/biblia", {
      headers: {
        cookie: `${ACCESS_CONTEXT_COOKIE_NAME}=${expiredCookie}`,
      },
    });

    const res = await middleware(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost:3000/aguardando-aprovacao"
    );
    const cleared = res.cookies.get(ACCESS_CONTEXT_COOKIE_NAME);
    expect(cleared?.value).toBe("");
    expect(cleared?.maxAge).toBe(0);
  });
});
