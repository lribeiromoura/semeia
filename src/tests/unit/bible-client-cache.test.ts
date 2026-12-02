import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BIBLE_CLIENT_CACHE_MAX_ENTRIES,
  BIBLE_CLIENT_CACHE_TTL_MS,
  clearBibleChapterMemoryCache,
  fetchBibleChapterCached,
  getBibleChapterCacheSize,
  getCachedBibleChapter,
  setCachedBibleChapter,
} from "@/lib/bible/client-cache";

describe("bible client session LRU cache", () => {
  beforeEach(() => {
    clearBibleChapterMemoryCache();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T15:00:00Z"));
  });

  afterEach(() => {
    clearBibleChapterMemoryCache();
    vi.useRealTimers();
  });

  it("evicts the least recently used entry when exceeding 30 chapters", () => {
    for (let ch = 1; ch <= BIBLE_CLIENT_CACHE_MAX_ENTRIES; ch += 1) {
      setCachedBibleChapter("NVT", 19, ch, [{ verse: 1, text: `Salmo ${ch}` }]);
    }
    expect(getBibleChapterCacheSize()).toBe(30);

    // Touch chapter 1 so chapter 2 becomes the oldest
    expect(getCachedBibleChapter("NVT", 19, 1)).toHaveLength(1);

    // Adding 31st chapter evicts chapter 2, keeping chapter 1
    setCachedBibleChapter("NVT", 19, 31, [{ verse: 1, text: "Salmo 31" }]);
    expect(getBibleChapterCacheSize()).toBe(30);
    expect(getCachedBibleChapter("NVT", 19, 1)).not.toBeNull();
    expect(getCachedBibleChapter("NVT", 19, 2)).toBeNull();
    expect(getCachedBibleChapter("NVT", 19, 31)).not.toBeNull();
  });

  it("expires entries after 30 minutes and clears completely on logout", () => {
    setCachedBibleChapter("NVI", 43, 3, [{ verse: 16, text: "Porque Deus..." }]);
    expect(getCachedBibleChapter("NVI", 43, 3)).toHaveLength(1);

    vi.advanceTimersByTime(BIBLE_CLIENT_CACHE_TTL_MS + 1000);
    expect(getCachedBibleChapter("NVI", 43, 3)).toBeNull();

    setCachedBibleChapter("NVI", 43, 1, [{ verse: 1, text: "No princípio..." }]);
    expect(getBibleChapterCacheSize()).toBe(1);

    clearBibleChapterMemoryCache();
    expect(getBibleChapterCacheSize()).toBe(0);
    expect(getCachedBibleChapter("NVI", 43, 1)).toBeNull();
  });

  it("deduplicates concurrent in-flight fetches for the same chapter", async () => {
    const mockFetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        verses: [{ verse: 1, text: "No princípio era o Verbo." }],
      }),
    })) as unknown as typeof fetch;

    const [a, b] = await Promise.all([
      fetchBibleChapterCached("NVT", 43, 1, mockFetch),
      fetchBibleChapterCached("NVT", 43, 1, mockFetch),
    ]);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(a).toEqual(b);

    // Subsequent call hits memory cache without another fetch
    const c = await fetchBibleChapterCached("NVT", 43, 1, mockFetch);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(c).toEqual(a);
  });
});
