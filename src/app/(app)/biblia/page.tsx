import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, BookOpen } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { normalizeTranslationCode } from "@/lib/bible/types";
import {
  BIBLE_BOOKS,
  formatChapterRef,
  getAdjacentChapters,
  type ChapterRef,
} from "@/lib/bible/catalog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function BibliaIndexPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const [{ data: profile }, { data: lastLog }] = await Promise.all([
    supabase
      .from("profiles")
      .select("preferred_translation")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("reading_logs")
      .select("chapters_json")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  let continueRef: ChapterRef = { book: 43, chapter: 1 }; // João 1 padrão
  const lastChapters = (lastLog?.chapters_json ?? []) as ChapterRef[];
  if (lastChapters.length > 0) {
    const last = lastChapters[lastChapters.length - 1];
    const adj = getAdjacentChapters(last);
    continueRef = adj.next ?? last;
  }

  const otBooks = BIBLE_BOOKS.filter((b) => b.testament === "OT");
  const ntBooks = BIBLE_BOOKS.filter((b) => b.testament === "NT");

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Bíblia</h1>
          <p className="text-sm text-muted-foreground">
            Leitura integrada em{" "}
            <span className="font-medium text-foreground">
              {normalizeTranslationCode(profile?.preferred_translation)}
            </span>
          </p>
        </div>
        <Badge variant="secondary">66 livros</Badge>
      </header>

      <Card className="border-primary/25 bg-accent/30">
        <CardHeader className="pb-3">
          <CardDescription>Continuar de onde você parou</CardDescription>
          <CardTitle className="font-serif text-xl">
            {formatChapterRef(continueRef)}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Button
            render={
              <Link
                href={`/biblia/${continueRef.book}/${continueRef.chapter}`}
              />
            }
          >
            <BookOpen className="size-4" />
            Abrir capítulo
            <ArrowRight className="size-4" />
          </Button>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Novo Testamento (27)
        </h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {ntBooks.map((book) => (
            <Link
              key={book.number}
              href={`/biblia/${book.number}/1`}
              className="flex items-center justify-between rounded-2xl border border-border/80 bg-card px-3.5 py-2.5 text-sm transition-colors hover:border-primary/40 hover:bg-secondary/40"
            >
              <span className="truncate font-medium">{book.name}</span>
              <span className="text-xs text-muted-foreground">
                {book.totalChapters}
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Antigo Testamento (39)
        </h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {otBooks.map((book) => (
            <Link
              key={book.number}
              href={`/biblia/${book.number}/1`}
              className="flex items-center justify-between rounded-2xl border border-border/80 bg-card px-3.5 py-2.5 text-sm transition-colors hover:border-primary/40 hover:bg-secondary/40"
            >
              <span className="truncate font-medium">{book.name}</span>
              <span className="text-xs text-muted-foreground">
                {book.totalChapters}
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
