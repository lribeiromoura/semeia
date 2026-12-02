import { NextResponse } from "next/server";
import { requireApprovedUser } from "@/lib/security/access";
import { consumeRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import { getBibleChapterWithCache } from "@/lib/bible/service";
import { BibleProviderError, isAllowedTranslationCode } from "@/lib/bible/types";
import { apiError, rateLimitError } from "@/lib/api/responses";

export async function GET(
  _request: Request,
  context: {
    params: Promise<{ translation: string; book: string; chapter: string }>;
  }
) {
  const auth = await requireApprovedUser("Faça login para ler a Bíblia.");
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;

  const rl = await consumeRateLimit(
    "bible_chapter",
    user.id,
    RATE_LIMITS.bibleChapter
  );
  if (!rl.allowed) {
    return rateLimitError(rl.retryAfterSeconds);
  }

  const { translation, book, chapter } = await context.params;
  if (!isAllowedTranslationCode(translation)) {
    return apiError(
      "INVALID_TRANSLATION",
      "Tradução bíblica não suportada. Selecione uma tradução disponível.",
      400
    );
  }

  const bookNumber = Number(book);
  const chapterNumber = Number(chapter);

  if (!Number.isInteger(bookNumber) || !Number.isInteger(chapterNumber)) {
    return apiError(
      "INVALID_REFERENCE",
      "Referência de livro ou capítulo inválida.",
      400
    );
  }

  try {
    const result = await getBibleChapterWithCache({
      supabase,
      translation,
      bookNumber,
      chapter: chapterNumber,
    });

    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    if (error instanceof BibleProviderError) {
      return apiError(error.code, error.message, error.status);
    }
    return apiError(
      "BIBLE_PROVIDER_UNAVAILABLE",
      "Não foi possível carregar este capítulo no momento.",
      503
    );
  }
}
