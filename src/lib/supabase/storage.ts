import type { SupabaseClient } from "@supabase/supabase-js";

const SIGNED_URL_TTL_SECONDS = 3600;

function isSafeStoragePath(path: string | null | undefined): path is string {
  if (!path) return false;
  const trimmed = path.trim();
  if (!trimmed || trimmed.startsWith("/") || trimmed.includes("..") || trimmed.includes("\\")) {
    return false;
  }
  return trimmed.split("/").every((seg) => seg.length > 0);
}

export async function createSignedUrlsMap(
  supabase: SupabaseClient,
  bucket: "checkin-photos" | "avatars",
  paths: (string | null | undefined)[]
): Promise<Map<string, string>> {
  const uniquePaths = [
    ...new Set(paths.filter(isSafeStoragePath).map((p) => p.trim())),
  ];
  const map = new Map<string, string>();
  if (uniquePaths.length === 0) return map;

  const { data } = await supabase.storage
    .from(bucket)
    .createSignedUrls(uniquePaths, SIGNED_URL_TTL_SECONDS);

  if (data) {
    for (const item of data) {
      if (item.path && item.signedUrl) {
        map.set(item.path, item.signedUrl);
      }
    }
  }
  return map;
}
