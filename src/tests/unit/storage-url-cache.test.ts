import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  clearSignedUrlCache,
  createSignedUrlsMap,
  invalidateSignedUrlCache,
} from "@/lib/supabase/storage";

function createMockSupabase() {
  const createSignedUrls = vi.fn(
    async (paths: string[], ttl: number) => ({
      data: paths.map((path) => ({
        path,
        signedUrl: `https://storage.local/signed/${path}?ttl=${ttl}&t=${Date.now()}`,
      })),
      error: null,
    })
  );

  const client = {
    storage: {
      from: vi.fn(() => ({
        createSignedUrls,
      })),
    },
  } as unknown as SupabaseClient;

  return { client, createSignedUrls };
}

describe("storage signed URL short-TTL cache", () => {
  beforeEach(() => {
    clearSignedUrlCache();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T15:00:00Z"));
  });

  afterEach(() => {
    clearSignedUrlCache();
    vi.useRealTimers();
  });

  it("short-circuits without calling storage when paths are empty or unsafe", async () => {
    const { client, createSignedUrls } = createMockSupabase();

    const map = await createSignedUrlsMap(client, "avatars", [
      null,
      undefined,
      "",
      "../escape.png",
      "/leading-slash.png",
    ]);

    expect(map.size).toBe(0);
    expect(createSignedUrls).not.toHaveBeenCalled();
  });

  it("deduplicates paths and serves repeated calls from cache within TTL", async () => {
    const { client, createSignedUrls } = createMockSupabase();

    const first = await createSignedUrlsMap(client, "avatars", [
      "user-1/avatar.webp",
      "user-1/avatar.webp",
    ]);
    expect(first.get("user-1/avatar.webp")).toContain("user-1/avatar.webp");
    expect(createSignedUrls).toHaveBeenCalledTimes(1);
    expect(createSignedUrls).toHaveBeenCalledWith(["user-1/avatar.webp"], 3600);

    // Second call within 10-minute TTL hits cache with 0 storage requests
    vi.advanceTimersByTime(5 * 60 * 1000);
    const second = await createSignedUrlsMap(client, "avatars", [
      "user-1/avatar.webp",
    ]);
    expect(second.get("user-1/avatar.webp")).toBe(first.get("user-1/avatar.webp"));
    expect(createSignedUrls).toHaveBeenCalledTimes(1);
  });

  it("re-signs only expired or explicitly invalidated paths", async () => {
    const { client, createSignedUrls } = createMockSupabase();

    await createSignedUrlsMap(client, "avatars", [
      "user-1/avatar.webp",
      "user-2/avatar.webp",
    ]);
    expect(createSignedUrls).toHaveBeenCalledTimes(1);

    invalidateSignedUrlCache("avatars", "user-1/avatar.webp");

    await createSignedUrlsMap(client, "avatars", [
      "user-1/avatar.webp",
      "user-2/avatar.webp",
    ]);
    expect(createSignedUrls).toHaveBeenCalledTimes(2);
    expect(createSignedUrls).toHaveBeenLastCalledWith(
      ["user-1/avatar.webp"],
      3600
    );

    // Advance past 10-minute TTL -> both must be re-signed
    vi.advanceTimersByTime(11 * 60 * 1000);
    await createSignedUrlsMap(client, "avatars", [
      "user-1/avatar.webp",
      "user-2/avatar.webp",
    ]);
    expect(createSignedUrls).toHaveBeenCalledTimes(3);
  });
});
