"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import {
  getAdjacentChapters,
  getBookByNumber,
} from "@/lib/bible/catalog";
import {
  DEFAULT_PT_BR_TRANSLATIONS,
  normalizeTranslationCode,
  type BibleVerse,
} from "@/lib/bible/types";
import {
  fetchBibleChapterCached,
  getCachedBibleChapter,
  prefetchBibleChapter,
} from "@/lib/bible/client-cache";
import { useReaderPreferences } from "@/hooks/use-reader-preferences";
import { CheckinPublishModal } from "@/components/checkin/CheckinPublishModal";
import { QuickCheckinModal } from "@/components/checkin/QuickCheckinModal";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Hitbox } from "@/components/ui/hitbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { BookPickerModal } from "./BookPickerModal";
import { VerseFloatingBar } from "./VerseFloatingBar";

interface BibleReaderProps {
  bookNumber: number;
  chapterNumber: number;
  initialTranslation: string;
}

export function BibleReader({
  bookNumber,
  chapterNumber,
  initialTranslation,
}: BibleReaderProps) {
  const book = getBookByNumber(bookNumber);
  const adjacent = getAdjacentChapters({
    book: bookNumber,
    chapter: chapterNumber,
  });

  const {
    fontScaleClass,
    canIncrease,
    canDecrease,
    increaseFont,
    decreaseFont,
  } = useReaderPreferences();

  const [translation, setTranslation] = React.useState(() =>
    normalizeTranslationCode(initialTranslation)
  );
  const [verses, setVerses] = React.useState<BibleVerse[]>(
    () =>
      getCachedBibleChapter(
        normalizeTranslationCode(initialTranslation),
        bookNumber,
        chapterNumber
      ) ?? []
  );
  const [loading, setLoading] = React.useState(
    () =>
      getCachedBibleChapter(
        normalizeTranslationCode(initialTranslation),
        bookNumber,
        chapterNumber
      ) === null
  );
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [selectedVerses, setSelectedVerses] = React.useState<number[]>([]);
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [publishOpen, setPublishOpen] = React.useState(false);
  const [physicalOpen, setPhysicalOpen] = React.useState(false);
  const requestSeqRef = React.useRef(0);

  const loadChapter = React.useCallback(
    async (forceRefresh = false) => {
      const seq = ++requestSeqRef.current;
      setErrorMsg(null);
      setSelectedVerses([]);

      if (!forceRefresh) {
        const cached = getCachedBibleChapter(
          translation,
          bookNumber,
          chapterNumber
        );
        if (cached) {
          setVerses(cached);
          setLoading(false);
          return;
        }
      }

      setLoading(true);

      try {
        const loadedVerses = await fetchBibleChapterCached(
          translation,
          bookNumber,
          chapterNumber
        );
        if (requestSeqRef.current !== seq) return;
        setVerses(loadedVerses);
      } catch (err) {
        if (requestSeqRef.current !== seq) return;
        const message =
          err instanceof Error && err.message
            ? err.message
            : "Sem conexão com o provedor da Bíblia. Você pode tentar novamente ou registrar sua leitura física.";
        setErrorMsg(message);
        setVerses([]);
      } finally {
        if (requestSeqRef.current === seq) {
          setLoading(false);
        }
      }
    },
    [translation, bookNumber, chapterNumber]
  );

  React.useEffect(() => {
    void loadChapter(false);
  }, [loadChapter]);

  // Gently prefetch the next chapter behind /api/bible/chapters/... once current chapter is ready
  React.useEffect(() => {
    if (loading || errorMsg || !adjacent.next) return;
    const nextRef = adjacent.next;
    const timer = setTimeout(() => {
      prefetchBibleChapter(translation, nextRef.book, nextRef.chapter);
    }, 250);
    return () => clearTimeout(timer);
  }, [loading, errorMsg, adjacent.next, translation]);

  function toggleVerse(verseNum: number) {
    setSelectedVerses((prev) =>
      prev.includes(verseNum)
        ? prev.filter((v) => v !== verseNum)
        : [...prev, verseNum].sort((a, b) => a - b)
    );
  }

  const highlightedInfo = React.useMemo(() => {
    if (selectedVerses.length === 0 || !book) return null;
    const picked = verses.filter((v) => selectedVerses.includes(v.verse));
    if (picked.length === 0) return null;

    const nums = picked.map((v) => v.verse);
    const isContiguous = nums.every((n, i) => i === 0 || n === nums[i - 1] + 1);
    const rangeLabel =
      nums.length === 1
        ? `${nums[0]}`
        : isContiguous
          ? `${nums[0]}–${nums[nums.length - 1]}`
          : nums.join(", ");

    return {
      ref: `${book.name} ${chapterNumber}:${rangeLabel} (${translation})`,
      text: picked.map((v) => v.text).join(" "),
    };
  }, [selectedVerses, verses, book, chapterNumber, translation]);

  async function handleCopyHighlight() {
    if (!highlightedInfo) return;
    await navigator.clipboard.writeText(
      `“${highlightedInfo.text}” — ${highlightedInfo.ref}`
    );
    toast.success("Versículo copiado!");
  }

  if (!book) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="size-4" />
        <AlertTitle>Capítulo não encontrado</AlertTitle>
        <AlertDescription>
          Escolha um livro válido para iniciar sua leitura.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-6 pb-16">
      {/* Reader Header Controls */}
      <div className="sticky top-0 z-20 -mx-4 flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-background/95 px-4 py-3 backdrop-blur-md sm:mx-0 sm:rounded-3xl sm:border">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => setPickerOpen(true)}
        >
          <BookOpen className="size-4 text-primary" />
          <span className="font-semibold">
            {book.name} {chapterNumber}
          </span>
        </Button>

        <div className="flex items-center gap-1.5">
          <Select
            value={translation}
            onValueChange={(v) => {
              if (v) setTranslation(v);
            }}
          >
            <SelectTrigger size="sm" className="w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DEFAULT_PT_BR_TRANSLATIONS.map((t) => (
                <SelectItem key={t.code} value={t.code}>
                  {t.code}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="inline-flex items-center rounded-full border border-border bg-card p-0.5">
            <Hitbox>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Diminuir tamanho da fonte"
                disabled={!canDecrease}
                onClick={decreaseFont}
              >
                <Minus className="size-3.5" />
              </Button>
            </Hitbox>
            <span className="px-1.5 text-[11px] font-medium text-muted-foreground select-none">
              Aa
            </span>
            <Hitbox>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Aumentar tamanho da fonte"
                disabled={!canIncrease}
                onClick={increaseFont}
              >
                <Plus className="size-3.5" />
              </Button>
            </Hitbox>
          </div>
        </div>
      </div>

      {/* Chapter Content */}
      <article className="mx-auto max-w-[65ch] space-y-6">
        <header className="space-y-1 text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            {book.testament === "OT" ? "Antigo Testamento" : "Novo Testamento"} ·{" "}
            {translation}
          </p>
          <h1 className="font-serif text-3xl font-semibold tracking-tight">
            {book.name} {chapterNumber}
          </h1>
          <p className="text-xs text-muted-foreground">
            Toque em qualquer versículo para destacar e anexar ao seu check-in.
          </p>
        </header>

        {loading ? (
          <div className="space-y-3 py-4">
            {Array.from({ length: 10 }).map((_, idx) => (
              <Skeleton key={idx} className="h-5 w-full rounded-lg" />
            ))}
          </div>
        ) : errorMsg ? (
          <div className="space-y-4 rounded-3xl border border-border bg-card p-6 text-center">
            <AlertCircle className="mx-auto size-8 text-streak" />
            <div className="space-y-1">
              <p className="font-semibold">Não foi possível carregar o texto</p>
              <p className="text-sm text-muted-foreground">{errorMsg}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => void loadChapter(true)}
              >
                <RefreshCw className="size-4" />
                Tentar novamente
              </Button>
              <Button type="button" onClick={() => setPhysicalOpen(true)}>
                Registrar leitura da Bíblia física
              </Button>
            </div>
          </div>
        ) : (
          <div className={`font-serif ${fontScaleClass} space-y-3 text-foreground`}>
            {verses.map((v) => {
              const isSelected = selectedVerses.includes(v.verse);
              return (
                <p
                  key={v.verse}
                  onClick={() => toggleVerse(v.verse)}
                  className={`cursor-pointer rounded-xl px-2 py-1 transition-colors ${
                    isSelected
                      ? "bg-accent/70 underline decoration-primary/40 decoration-dotted underline-offset-4"
                      : "hover:bg-secondary/40"
                  }`}
                >
                  <sup className="mr-1.5 font-sans text-xs font-semibold tabular-nums text-muted-foreground select-none">
                    {v.verse}
                  </sup>
                  {v.text}
                </p>
              );
            })}
          </div>
        )}

        {/* Complete Reading CTA & Prev/Next Chapter */}
        {!loading && !errorMsg ? (
          <div className="space-y-4 border-t border-border pt-6">
            <Button
              type="button"
              size="lg"
              className="w-full"
              onClick={() => setPublishOpen(true)}
            >
              <CheckCircle2 className="size-4" />
              Concluir leitura de {book.name} {chapterNumber}
            </Button>

            <div className="flex items-center justify-between gap-2">
              {adjacent.prev ? (
                <Hitbox>
                  <Button
                    variant="outline"
                    size="sm"
                    render={
                      <Link
                        href={`/biblia/${adjacent.prev.book}/${adjacent.prev.chapter}`}
                      />
                    }
                  >
                    <ChevronLeft className="size-4" />
                    Anterior
                  </Button>
                </Hitbox>
              ) : (
                <span />
              )}

              {adjacent.next ? (
                <Hitbox>
                  <Button
                    variant="outline"
                    size="sm"
                    render={
                      <Link
                        href={`/biblia/${adjacent.next.book}/${adjacent.next.chapter}`}
                      />
                    }
                  >
                    Próximo
                    <ChevronRight className="size-4" />
                  </Button>
                </Hitbox>
              ) : null}
            </div>
          </div>
        ) : null}
      </article>

      {highlightedInfo ? (
        <VerseFloatingBar
          selectedRefLabel={highlightedInfo.ref}
          onAttachToCheckin={() => setPublishOpen(true)}
          onCopy={handleCopyHighlight}
          onClear={() => setSelectedVerses([])}
        />
      ) : null}

      <BookPickerModal
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        currentBook={bookNumber}
        currentChapter={chapterNumber}
      />

      <CheckinPublishModal
        open={publishOpen}
        onOpenChange={setPublishOpen}
        chapters={[{ book: bookNumber, chapter: chapterNumber }]}
        translationCode={translation}
        source="in_app"
        highlightedVerseRef={highlightedInfo?.ref ?? null}
        highlightedVerseText={highlightedInfo?.text ?? null}
        onSuccess={() => setSelectedVerses([])}
      />

      <QuickCheckinModal
        open={physicalOpen}
        onOpenChange={setPhysicalOpen}
        preferredTranslation={translation}
      />
    </div>
  );
}
