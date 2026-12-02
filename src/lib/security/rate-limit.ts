import crypto from "crypto";
import { createAdminClient, hasAdminClientConfig } from "@/lib/supabase/admin";

export interface RateLimitConfig {
  limit: number;
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export const RATE_LIMITS = {
  authSignup: { limit: 10, windowSeconds: 900 },
  authChangePassword: { limit: 5, windowSeconds: 900 },
  inviteJoin: { limit: 20, windowSeconds: 600 },
  bibleChapter: { limit: 60, windowSeconds: 60 },
  readingsCreate: { limit: 15, windowSeconds: 300 },
  checkinUpdate: { limit: 20, windowSeconds: 300 },
  challengesCreate: { limit: 10, windowSeconds: 600 },
  inviteRegenerate: { limit: 10, windowSeconds: 600 },
  socialWrite: { limit: 30, windowSeconds: 60 },
  mediaUpload: { limit: 15, windowSeconds: 300 },
} as const satisfies Record<string, RateLimitConfig>;

/**
 * Extracts a privacy-preserving hashed client IP from incoming request headers.
 */
export function getClientIpHash(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");
  const rawIp =
    (forwarded ? forwarded.split(",")[0]?.trim() : null) ||
    realIp?.trim() ||
    "unknown";

  return crypto
    .createHash("sha256")
    .update(`semeia-rl:${rawIp}`)
    .digest("hex")
    .slice(0, 24);
}

/**
 * Consumes one token from PostgreSQL-backed rate_limit_buckets via service_role RPC.
 * Fails open only if service_role is unconfigured in local dev without admin key.
 */
export async function consumeRateLimit(
  scope: string,
  subject: string,
  config: RateLimitConfig
): Promise<RateLimitResult> {
  if (!hasAdminClientConfig()) {
    return {
      allowed: true,
      remaining: config.limit,
      retryAfterSeconds: 0,
    };
  }

  const admin = createAdminClient();
  const bucketKey = `${scope}:${subject}`;

  const { data, error } = await admin.rpc("consume_rate_limit", {
    p_key: bucketKey,
    p_limit: config.limit,
    p_window_seconds: config.windowSeconds,
  });

  if (error || !data || typeof data !== "object") {
    return {
      allowed: true,
      remaining: config.limit,
      retryAfterSeconds: 0,
    };
  }

  const payload = data as {
    allowed?: boolean;
    remaining?: number;
    retry_after_seconds?: number;
  };

  return {
    allowed: payload.allowed !== false,
    remaining: typeof payload.remaining === "number" ? payload.remaining : 0,
    retryAfterSeconds:
      typeof payload.retry_after_seconds === "number"
        ? payload.retry_after_seconds
        : config.windowSeconds,
  };
}
