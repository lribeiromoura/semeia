"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  BIBLE_BOOKS,
  formatChapterRef,
  type ChapterRef,
} from "@/lib/bible/catalog";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface PhysicalReadingFormProps {
  onConfirmChapters: (chapters: ChapterRef[]) => void;
}

export function PhysicalReadingForm({
  onConfirmChapters,
}: PhysicalReadingFormProps) {
  const [bookNumber, setBookNumber] = React.useState("43"); // João
  const [chapterStart, setChapterStart] = React.useState("1");
  const [chapterEnd, setChapterEnd] = React.useState("1");
  const [selected, setSelected] = React.useState<ChapterRef[]>([]);

  const selectedBook = BIBLE_BOOKS.find((b) => b.number === Number(bookNumber));

  function handleAddRange() {
    if (!selectedBook) return;
    const start = Number(chapterStart);
    const end = Number(chapterEnd || chapterStart);

    if (
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < 1 ||
      end < start ||
      end > selectedBook.totalChapters
    ) {
      toast.error(
        `Informe capítulos válidos de 1 a ${selectedBook.totalChapters}.`
      );
      return;
    }

    const toAdd: ChapterRef[] = [];
    for (let ch = start; ch <= end; ch++) {
      toAdd.push({ book: selectedBook.number, chapter: ch });
    }

    setSelected((prev) => {
      const existing = new Set(prev.map((p) => `${p.book}:${p.chapter}`));
      const merged = [...prev];
      for (const item of toAdd) {
        const key = `${item.book}:${item.chapter}`;
        if (!existing.has(key)) {
          merged.push(item);
          existing.add(key);
        }
      }
      return merged;
    });
  }

  function handleContinue() {
    if (selected.length > 0) {
      onConfirmChapters(selected);
      return;
    }

    // If user didn't click "+" yet, use the currently filled range directly (less friction!)
    if (!selectedBook) return;
    const start = Number(chapterStart);
    const end = Number(chapterEnd || chapterStart);
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < 1 ||
      end < start ||
      end > selectedBook.totalChapters
    ) {
      toast.error(
        `Informe capítulos válidos de 1 a ${selectedBook.totalChapters}.`
      );
      return;
    }

    const direct: ChapterRef[] = [];
    for (let ch = start; ch <= end; ch++) {
      direct.push({ book: selectedBook.number, chapter: ch });
    }
    onConfirmChapters(direct);
  }

  return (
    <div className="space-y-4">
      <Field>
        <FieldLabel>Livro lido</FieldLabel>
        <Select
          value={bookNumber}
          onValueChange={(v) => {
            if (v) {
              setBookNumber(v);
              setChapterStart("1");
              setChapterEnd("1");
            }
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {BIBLE_BOOKS.map((book) => (
              <SelectItem key={book.number} value={String(book.number)}>
                {book.name} ({book.totalChapters} caps.)
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field>
          <FieldLabel htmlFor="phys-start">Do capítulo</FieldLabel>
          <Input
            id="phys-start"
            type="number"
            min={1}
            max={selectedBook?.totalChapters ?? 150}
            value={chapterStart}
            onChange={(e) => {
              setChapterStart(e.target.value);
              if (Number(chapterEnd) < Number(e.target.value)) {
                setChapterEnd(e.target.value);
              }
            }}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="phys-end">Até o capítulo</FieldLabel>
          <Input
            id="phys-end"
            type="number"
            min={Number(chapterStart) || 1}
            max={selectedBook?.totalChapters ?? 150}
            value={chapterEnd}
            onChange={(e) => setChapterEnd(e.target.value)}
          />
        </Field>
      </div>

      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="w-full"
        onClick={handleAddRange}
      >
        <Plus className="size-4" />
        Adicionar outro livro/capítulo à mesma leitura
      </Button>

      {selected.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 rounded-2xl bg-secondary/40 p-3">
          {selected.map((ref) => (
            <span
              key={`${ref.book}:${ref.chapter}`}
              className="inline-flex items-center gap-1 rounded-full bg-background px-2.5 py-1 text-xs font-medium border border-border"
            >
              {formatChapterRef(ref)}
              <button
                type="button"
                aria-label={`Remover ${formatChapterRef(ref)}`}
                onClick={() =>
                  setSelected((prev) =>
                    prev.filter(
                      (x) => !(x.book === ref.book && x.chapter === ref.chapter)
                    )
                  )
                }
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="size-3" />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      <Button
        type="button"
        size="lg"
        className="w-full"
        onClick={handleContinue}
      >
        Continuar para check-in
      </Button>
    </div>
  );
}
