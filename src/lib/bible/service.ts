import { getBookByNumber, isValidChapterRef } from "./catalog";
import { getActiveBibleProvider } from "./providers/fallback";
import {
  BibleProviderError,
  isAllowedTranslationCode,
  normalizeTranslationCode,
  type BibleTranslation,
  type BibleVerse,
} from "./types";
import { createAdminClient, hasAdminClientConfig } from "@/lib/supabase/admin";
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

  if (!isAllowedTranslationCode(translation)) {
    throw new BibleProviderError(
      "INVALID_TRANSLATION",
      "Tradução bíblica não suportada. Escolha uma tradução disponível no aplicativo.",
      400
    );
  }

  const book = getBookByNumber(bookNumber);
  if (!book || !isValidChapterRef({ book: bookNumber, chapter })) {
    throw new BibleProviderError(
      "INVALID_REFERENCE",
      "Livro ou capítulo inválido.",
      400
    );
  }

  const provider = getActiveBibleProvider();

  // 1. Check PostgreSQL bible_chapter_cache first (read-only via RLS for approved users)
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

  // 3. Persist to bible_chapter_cache strictly via server-only service_role client
  if (hasAdminClientConfig()) {
    try {
      const admin = createAdminClient();
      await admin.from("bible_chapter_cache").upsert(
        {
          provider: fetched.provider,
          translation_code: fetched.translation.toUpperCase(),
          book_number: bookNumber,
          chapter_number: chapter,
          verses_json: fetched.verses,
          fetched_at: new Date().toISOString(),
        },
        { onConflict: "provider,translation_code,book_number,chapter_number" }
      );
    } catch {
      // Best-effort cache write; reading still succeeds even if cache persist fails
    }
  }

  return {
    provider: fetched.provider,
    translation: fetched.translation,
    book,
    chapter,
    cached: false,
    verses: fetched.verses,
  };
}
