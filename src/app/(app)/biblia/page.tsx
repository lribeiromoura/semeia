import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import {
  getRequestProfile,
  getRequestSupabase,
  getRequestUser,
} from "@/lib/server/request-context";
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
import { Skeleton } from "@/components/ui/skeleton";

const OT_BOOKS = BIBLE_BOOKS.filter((b) => b.testament === "OT");
const NT_BOOKS = BIBLE_BOOKS.filter((b) => b.testament === "NT");

function ContinueReadingSkeleton() {
  return (
    <Card className="border-primary/25 bg-accent/30">
      <CardHeader className="pb-3 space-y-2">
        <Skeleton className="h-4 w-48 rounded-md" />
        <Skeleton className="h-7 w-36 rounded-md" />
      </CardHeader>
      <CardContent className="flex items-center justify-between gap-2">
        <Skeleton className="h-10 w-40 rounded-full" />
        <Skeleton className="h-6 w-14 rounded-full" />
      </CardContent>
    </Card>
  );
}

async function BibleContinueSection() {
  const user = await getRequestUser();
  let preferredTranslation = "NVT";
  let continueRef: ChapterRef = { book: 43, chapter: 1 }; // João 1 padrão

  if (user) {
    const supabase = await getRequestSupabase();
    const [profile, { data: lastLog }] = await Promise.all([
      getRequestProfile(),
      supabase
        .from("reading_logs")
        .select("chapters_json")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    preferredTranslation = normalizeTranslationCode(
      profile?.preferred_translation
    );

    const lastChapters = (lastLog?.chapters_json ?? []) as ChapterRef[];
    if (lastChapters.length > 0) {
      const last = lastChapters[lastChapters.length - 1];
      const adj = getAdjacentChapters(last);
      continueRef = adj.next ?? last;
    }
  }

  return (
    <Card className="border-primary/25 bg-accent/30">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardDescription>Continuar de onde você parou</CardDescription>
          <Badge variant="outline">{preferredTranslation}</Badge>
        </div>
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
  );
}

export default function BibliaIndexPage() {
  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Bíblia</h1>
          <p className="text-sm text-muted-foreground">
            Leitura integrada no Semeia
          </p>
        </div>
        <Badge variant="secondary">66 livros</Badge>
      </header>

      <Suspense fallback={<ContinueReadingSkeleton />}>
        <BibleContinueSection />
      </Suspense>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Novo Testamento (27)
        </h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {NT_BOOKS.map((book) => (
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
          {OT_BOOKS.map((book) => (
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
