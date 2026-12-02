import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getBibleChapterWithCache } from "@/lib/bible/service";
import { BibleProviderError } from "@/lib/bible/types";
import { apiError } from "@/lib/api/responses";

export async function GET(
  _request: Request,
  context: {
    params: Promise<{ translation: string; book: string; chapter: string }>;
  }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return apiError("UNAUTHORIZED", "Faça login para ler a Bíblia.", 401);
  }

  const { translation, book, chapter } = await context.params;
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
