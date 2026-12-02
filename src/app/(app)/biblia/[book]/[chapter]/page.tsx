import { notFound, redirect } from "next/navigation";
import {
  getRequestProfile,
  getRequestUser,
} from "@/lib/server/request-context";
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

  const [user, profile] = await Promise.all([
    getRequestUser(),
    getRequestProfile(),
  ]);

  if (!user) redirect("/login");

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
