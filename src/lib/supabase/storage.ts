import type { SupabaseClient } from "@supabase/supabase-js";

const SIGNED_URL_TTL_SECONDS = 3600;

export async function createSignedUrlsMap(
  supabase: SupabaseClient,
  bucket: "checkin-photos" | "avatars",
  paths: (string | null | undefined)[]
): Promise<Map<string, string>> {
  const uniquePaths = [
    ...new Set(paths.filter((p): p is string => Boolean(p && p.trim()))),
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
