import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isValidChapterRef } from "@/lib/bible/catalog";
import { normalizeTranslationCode } from "@/lib/bible/types";
import { BibleReader } from "@/components/bible/BibleReader";

export default async function BibleChapterPage({
  params,
}: {
  params: Promise<{ book: string; chapter: string }>;
}) {
  const { book, chapter } = await params;
  const bookNumber = Number(book);
  const chapterNumber = Number(chapter);

  if (!isValidChapterRef({ book: bookNumber, chapter: chapterNumber })) {
    notFound();
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("preferred_translation")
    .eq("id", user.id)
    .maybeSingle();

  return (
    <BibleReader
      bookNumber={bookNumber}
      chapterNumber={chapterNumber}
      initialTranslation={normalizeTranslationCode(
        profile?.preferred_translation
      )}
    />
  );
}
