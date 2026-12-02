"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { BIBLE_BOOKS, type BibleBook } from "@/lib/bible/catalog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ResponsiveModal } from "@/components/ui/responsive-modal";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface BookPickerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentBook?: number;
  currentChapter?: number;
}

export function BookPickerModal({
  open,
  onOpenChange,
  currentBook,
  currentChapter,
}: BookPickerModalProps) {
  const router = useRouter();
  const [testament, setTestament] = React.useState<"OT" | "NT">("NT");
  const [search, setSearch] = React.useState("");
  const [pickedBook, setPickedBook] = React.useState<BibleBook | null>(null);

  const filteredBooks = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return BIBLE_BOOKS.filter((b) => {
      if (q) {
        return (
          b.name.toLowerCase().includes(q) ||
          b.abbrev.toLowerCase().includes(q)
        );
      }
      return b.testament === testament;
    });
  }, [search, testament]);

  function handleSelectChapter(bookNum: number, chapterNum: number) {
    onOpenChange(false);
    setPickedBook(null);
    router.push(`/biblia/${bookNum}/${chapterNum}`);
  }

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={(next) => {
        if (!next) setPickedBook(null);
        onOpenChange(next);
      }}
      title={pickedBook ? pickedBook.name : "Escolher livro e capítulo"}
      description={
        pickedBook
          ? `Selecione um capítulo (1–${pickedBook.totalChapters})`
          : "Navegue pelos 66 livros da Bíblia."
      }
    >
      {pickedBook ? (
        <div className="space-y-4">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setPickedBook(null)}
          >
            ← Voltar para livros
          </Button>
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-7">
            {Array.from(
              { length: pickedBook.totalChapters },
              (_, i) => i + 1
            ).map((ch) => {
              const isCurrent =
                pickedBook.number === currentBook && ch === currentChapter;
              return (
                <Button
                  key={ch}
                  type="button"
                  variant={isCurrent ? "default" : "outline"}
                  size="sm"
                  onClick={() => handleSelectChapter(pickedBook.number, ch)}
                >
                  {ch}
                </Button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar livro (ex.: João, Salmos...)"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {!search.trim() ? (
            <Tabs
              value={testament}
              onValueChange={(v) => setTestament(v as "OT" | "NT")}
            >
              <TabsList className="w-full">
                <TabsTrigger value="OT">Antigo Testamento</TabsTrigger>
                <TabsTrigger value="NT">Novo Testamento</TabsTrigger>
              </TabsList>
            </Tabs>
          ) : null}

          <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
            {filteredBooks.map((book) => (
              <Button
                key={book.number}
                type="button"
                variant={book.number === currentBook ? "secondary" : "outline"}
                className="justify-between px-3 text-left"
                onClick={() => setPickedBook(book)}
              >
                <span className="truncate">{book.name}</span>
                <span className="text-xs text-muted-foreground">
                  {book.totalChapters}
                </span>
              </Button>
            ))}
          </div>
        </div>
      )}
    </ResponsiveModal>
  );
}
