import type { BibleVerse } from "./types";

export const BIBLE_CLIENT_CACHE_MAX_ENTRIES = 30;
export const BIBLE_CLIENT_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes in session RAM

export interface BibleChapterCacheEntry {
  key: string;
  verses: BibleVerse[];
  cachedAtMs: number;
}

const chapterCache = new Map<string, BibleChapterCacheEntry>();
const inFlightRequests = new Map<string, Promise<BibleVerse[]>>();

export function buildBibleCacheKey(
  translation: string,
  bookNumber: number,
  chapterNumber: number
): string {
  return `${translation.trim().toUpperCase()}:${bookNumber}:${chapterNumber}`;
}

export function getCachedBibleChapter(
  translation: string,
  bookNumber: number,
  chapterNumber: number,
  nowMs: number = Date.now()
): BibleVerse[] | null {
  const key = buildBibleCacheKey(translation, bookNumber, chapterNumber);
  const entry = chapterCache.get(key);
  if (!entry) return null;

  if (nowMs - entry.cachedAtMs > BIBLE_CLIENT_CACHE_TTL_MS) {
    chapterCache.delete(key);
    return null;
  }

  // Refresh LRU order
  chapterCache.delete(key);
  chapterCache.set(key, entry);
  return entry.verses;
}

export function setCachedBibleChapter(
  translation: string,
  bookNumber: number,
  chapterNumber: number,
  verses: BibleVerse[],
  nowMs: number = Date.now()
): void {
  const key = buildBibleCacheKey(translation, bookNumber, chapterNumber);
  if (chapterCache.has(key)) {
    chapterCache.delete(key);
  } else if (chapterCache.size >= BIBLE_CLIENT_CACHE_MAX_ENTRIES) {
    const oldestKey = chapterCache.keys().next().value;
    if (oldestKey) {
      chapterCache.delete(oldestKey);
    }
  }

  chapterCache.set(key, {
    key,
    verses,
    cachedAtMs: nowMs,
  });
}

export async function fetchBibleChapterCached(
  translation: string,
  bookNumber: number,
  chapterNumber: number,
  fetchImpl: typeof fetch = fetch
): Promise<BibleVerse[]> {
  const cached = getCachedBibleChapter(translation, bookNumber, chapterNumber);
  if (cached) {
    return cached;
  }

  const key = buildBibleCacheKey(translation, bookNumber, chapterNumber);
  const existingInFlight = inFlightRequests.get(key);
  if (existingInFlight) {
    return existingInFlight;
  }

  const requestPromise = (async () => {
    const res = await fetchImpl(
      `/api/bible/chapters/${encodeURIComponent(
        translation
      )}/${bookNumber}/${chapterNumber}`
    );
    const data = await res.json();

    if (!res.ok) {
      throw new Error(
        data?.error?.message ||
          "Não foi possível carregar este capítulo no momento."
      );
    }

    const verses = (data?.verses ?? []) as BibleVerse[];
    setCachedBibleChapter(translation, bookNumber, chapterNumber, verses);
    return verses;
  })();

  inFlightRequests.set(key, requestPromise);

  try {
    return await requestPromise;
  } finally {
    inFlightRequests.delete(key);
  }
}

export function prefetchBibleChapter(
  translation: string,
  bookNumber: number,
  chapterNumber: number,
  fetchImpl: typeof fetch = fetch
): void {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return;
  }
  if (getCachedBibleChapter(translation, bookNumber, chapterNumber)) {
    return;
  }
  void fetchBibleChapterCached(
    translation,
    bookNumber,
    chapterNumber,
    fetchImpl
  ).catch(() => {
    // Silent best-effort prefetch
  });
}

export function clearBibleChapterMemoryCache(): void {
  chapterCache.clear();
  inFlightRequests.clear();
}

export function getBibleChapterCacheSize(): number {
  return chapterCache.size;
}
