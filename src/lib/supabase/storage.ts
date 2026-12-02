import type { SupabaseClient } from "@supabase/supabase-js";

const SIGNED_URL_TTL_SECONDS = 3600;
const SIGNED_URL_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes (50 min safety margin)
const SIGNED_URL_CACHE_MAX_ENTRIES = 500;

export type PrivateStorageBucket = "checkin-photos" | "avatars";

export interface SignedUrlCacheEntry {
  key: string;
  signedUrl: string;
  expiresAtMs: number;
}

const signedUrlCache = new Map<string, SignedUrlCacheEntry>();

function buildCacheKey(bucket: PrivateStorageBucket, path: string): string {
  return `${bucket}:${path}`;
}

function getCachedSignedUrl(
  bucket: PrivateStorageBucket,
  path: string,
  nowMs: number
): string | null {
  const key = buildCacheKey(bucket, path);
  const entry = signedUrlCache.get(key);
  if (!entry) return null;

  if (entry.expiresAtMs <= nowMs) {
    signedUrlCache.delete(key);
    return null;
  }

  // Refresh LRU recency
  signedUrlCache.delete(key);
  signedUrlCache.set(key, entry);
  return entry.signedUrl;
}

function setCachedSignedUrl(
  bucket: PrivateStorageBucket,
  path: string,
  signedUrl: string,
  nowMs: number
): void {
  const key = buildCacheKey(bucket, path);
  if (signedUrlCache.has(key)) {
    signedUrlCache.delete(key);
  } else if (signedUrlCache.size >= SIGNED_URL_CACHE_MAX_ENTRIES) {
    const oldestKey = signedUrlCache.keys().next().value;
    if (oldestKey) {
      signedUrlCache.delete(oldestKey);
    }
  }

  signedUrlCache.set(key, {
    key,
    signedUrl,
    expiresAtMs: nowMs + SIGNED_URL_CACHE_TTL_MS,
  });
}

export function invalidateSignedUrlCache(
  bucket: PrivateStorageBucket,
  path: string | null | undefined
): void {
  if (!path) return;
  const trimmed = path.trim();
  if (!trimmed) return;
  signedUrlCache.delete(buildCacheKey(bucket, trimmed));
}

export function clearSignedUrlCache(): void {
  signedUrlCache.clear();
}

function isSafeStoragePath(path: string | null | undefined): path is string {
  if (!path) return false;
  const trimmed = path.trim();
  if (
    !trimmed ||
    trimmed.startsWith("/") ||
    trimmed.includes("..") ||
    trimmed.includes("\\")
  ) {
    return false;
  }
  return trimmed.split("/").every((seg) => seg.length > 0);
}

/**
 * Generates (or reuses from short-TTL server memory cache) signed URLs for paths
 * ALREADY authorized by RLS queries in the current request.
 */
export async function createSignedUrlsMap(
  supabase: SupabaseClient,
  bucket: PrivateStorageBucket,
  paths: (string | null | undefined)[]
): Promise<Map<string, string>> {
  const uniquePaths = [
    ...new Set(paths.filter(isSafeStoragePath).map((p) => p.trim())),
  ];
  const map = new Map<string, string>();
  if (uniquePaths.length === 0) return map;

  const nowMs = Date.now();
  const missingPaths: string[] = [];

  for (const path of uniquePaths) {
    const cached = getCachedSignedUrl(bucket, path, nowMs);
    if (cached) {
      map.set(path, cached);
    } else {
      missingPaths.push(path);
    }
  }

  if (missingPaths.length === 0) {
    return map;
  }

  const { data } = await supabase.storage
    .from(bucket)
    .createSignedUrls(missingPaths, SIGNED_URL_TTL_SECONDS);

  if (data) {
    const fillNowMs = Date.now();
    for (const item of data) {
      if (item.path && item.signedUrl) {
        map.set(item.path, item.signedUrl);
        setCachedSignedUrl(bucket, item.path, item.signedUrl, fillNowMs);
      }
    }
  }

  return map;
}
