import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import {
  getAccountAccess,
  isConfiguredPlatformAdminEmail,
} from "@/lib/security/access";
import {
  ACCESS_CONTEXT_COOKIE_NAME,
  verifyAccessContextCookieByToken,
} from "@/lib/security/access-cookie";
import type {
  ApprovalStatus,
  ProfileRow,
  ThemePreference,
} from "@/lib/supabase/database.types";

export interface RequestUserIdentity {
  id: string;
  email: string;
}

export interface RequestAuthContext {
  userId: string;
  email: string;
  approvalStatus: ApprovalStatus;
  isPlatformAdmin: boolean;
}

export interface RequestProfileSummary {
  id: string;
  display_name: string;
  avatar_path: string | null;
  preferred_translation: string;
  theme_preference: ThemePreference;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
}

const PROFILE_SELECT_COLUMNS =
  "id, display_name, avatar_path, preferred_translation, theme_preference, onboarding_completed, created_at, updated_at";

/**
 * Request-scoped Supabase SSR client shared between layout.tsx and page.tsx.
 */
export const getRequestSupabase = cache(async () => createClient());

/**
 * Fast, cryptographically verified check against the server-only HMAC cookie
 * bound to SHA-256(access_token). Eliminates duplicate Auth & account_access
 * network round-trips across middleware.ts, layout.tsx, and page.tsx even on
 * symmetric HS256 Supabase projects.
 */
const getVerifiedRequestCookieContext = cache(async () => {
  const cookieStore = await cookies();
  const rawAccessCookie = cookieStore.get(ACCESS_CONTEXT_COOKIE_NAME)?.value;
  if (!rawAccessCookie) return null;

  const supabase = await getRequestSupabase();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const accessToken = session?.access_token;
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (
    !accessToken ||
    (typeof session?.expires_at === "number" &&
      session.expires_at <= nowSeconds)
  ) {
    return null;
  }

  return verifyAccessContextCookieByToken(
    rawAccessCookie,
    accessToken,
    nowSeconds
  );
});

/**
 * Request-scoped authenticated user identity.
 * Reuses the HMAC-verified token-bound cookie minted by middleware when valid,
 * otherwise verifies JWT claims via supabase.auth.getClaims().
 */
export const getRequestUser = cache(
  async (): Promise<RequestUserIdentity | null> => {
    const verifiedCookie = await getVerifiedRequestCookieContext();
    if (verifiedCookie) {
      return {
        id: verifiedCookie.uid,
        email: verifiedCookie.em,
      };
    }

    const supabase = await getRequestSupabase();
    try {
      const { data, error } = await supabase.auth.getClaims();
      if (error || !data?.claims?.sub) {
        return null;
      }

      return {
        id: data.claims.sub,
        email: typeof data.claims.email === "string" ? data.claims.email : "",
      };
    } catch {
      return null;
    }
  }
);

/**
 * Request-scoped authentication + approval context for navigation rendering.
 * Reuses the short-lived HMAC-signed semeia_access_ctx cookie (<= 45s) when valid,
 * falling back to live DB verification otherwise.
 * NOTE: Never use this for API mutations or /admin/aprovacoes live authorization guards.
 */
export const getRequestAuth = cache(
  async (): Promise<RequestAuthContext | null> => {
    const verifiedCookie = await getVerifiedRequestCookieContext();
    if (verifiedCookie && verifiedCookie.st === "approved") {
      const envAdmin = isConfiguredPlatformAdminEmail(verifiedCookie.em);
      return {
        userId: verifiedCookie.uid,
        email: verifiedCookie.em,
        approvalStatus: "approved",
        isPlatformAdmin: verifiedCookie.adm || envAdmin,
      };
    }

    const user = await getRequestUser();
    if (!user) return null;

    const envAdmin = isConfiguredPlatformAdminEmail(user.email);
    const supabase = await getRequestSupabase();
    const access = await getAccountAccess(supabase, {
      id: user.id,
      email: user.email,
    });

    const approvalStatus: ApprovalStatus =
      access?.approval_status ?? (envAdmin ? "approved" : "pending");
    const isPlatformAdmin = Boolean(access?.is_platform_admin) || envAdmin;

    return {
      userId: user.id,
      email: user.email,
      approvalStatus,
      isPlatformAdmin,
    };
  }
);

/**
 * Request-scoped user profile summary shared across layout.tsx and tab pages
 * within the same HTTP request.
 */
export const getRequestProfile = cache(
  async (): Promise<RequestProfileSummary | null> => {
    const user = await getRequestUser();
    if (!user) return null;

    const supabase = await getRequestSupabase();
    const { data } = await supabase
      .from("profiles")
      .select(PROFILE_SELECT_COLUMNS)
      .eq("id", user.id)
      .maybeSingle();

    return (data as ProfileRow | null) ?? null;
  }
);
