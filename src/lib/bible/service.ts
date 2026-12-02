import { getBookByNumber, isValidChapterRef } from "./catalog";
import { getActiveBibleProvider } from "./providers/fallback";
import {
  BibleProviderError,
  normalizeTranslationCode,
  type BibleTranslation,
  type BibleVerse,
} from "./types";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface ChapterResponseDTO {
  provider: string;
  translation: string;
  book: {
    number: number;
    name: string;
    abbrev: string;
    testament: "OT" | "NT";
    totalChapters: number;
  };
  chapter: number;
  cached: boolean;
  verses: BibleVerse[];
}

export async function listAvailableTranslations(): Promise<{
  provider: string;
  translations: BibleTranslation[];
}> {
  const provider = getActiveBibleProvider();
  const translations = await provider.getTranslations();
  return {
    provider: provider.id,
    translations,
  };
}

export async function getBibleChapterWithCache(params: {
  supabase: SupabaseClient;
  translation: string;
  bookNumber: number;
  chapter: number;
}): Promise<ChapterResponseDTO> {
  const { supabase, bookNumber, chapter } = params;
  const translation = normalizeTranslationCode(params.translation);

  const book = getBookByNumber(bookNumber);
  if (!book || !isValidChapterRef({ book: bookNumber, chapter })) {
    throw new BibleProviderError(
      "INVALID_REFERENCE",
      "Livro ou capítulo inválido.",
      400
    );
  }

  const provider = getActiveBibleProvider();

  // 1. Check PostgreSQL bible_chapter_cache first
  const { data: cachedRow } = await supabase
    .from("bible_chapter_cache")
    .select("verses_json")
    .eq("provider", provider.id)
    .eq("translation_code", translation)
    .eq("book_number", bookNumber)
    .eq("chapter_number", chapter)
    .maybeSingle();

  if (cachedRow && Array.isArray(cachedRow.verses_json)) {
    return {
      provider: provider.id,
      translation,
      book,
      chapter,
      cached: true,
      verses: cachedRow.verses_json as BibleVerse[],
    };
  }

  // 2. Cache miss: fetch from active BibleProvider adapter
  const fetched = await provider.getChapter(translation, bookNumber, chapter);

  // 3. Persist to bible_chapter_cache via SECURITY DEFINER RPC (best-effort)
  await supabase.rpc("upsert_bible_chapter_cache", {
    p_provider: fetched.provider,
    p_translation_code: fetched.translation,
    p_book_number: bookNumber,
    p_chapter_number: chapter,
    p_verses_json: fetched.verses,
  });

  return {
    provider: fetched.provider,
    translation: fetched.translation,
    book,
    chapter,
    cached: false,
    verses: fetched.verses,
  };
}
