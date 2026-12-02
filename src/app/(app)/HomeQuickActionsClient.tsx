"use client";

import * as React from "react";
import Link from "next/link";
import { BookOpen, Plus } from "lucide-react";
import { formatChapterRef, type ChapterRef } from "@/lib/bible/catalog";
import { QuickCheckinModal } from "@/components/checkin/QuickCheckinModal";
import { Button } from "@/components/ui/button";

interface HomeQuickActionsClientProps {
  continueRef: ChapterRef;
  preferredTranslation: string;
}

export function HomeQuickActionsClient({
  continueRef,
  preferredTranslation,
}: HomeQuickActionsClientProps) {
  const [quickOpen, setQuickOpen] = React.useState(false);

  return (
    <>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <Button
          size="lg"
          className="w-full"
          render={
            <Link href={`/biblia/${continueRef.book}/${continueRef.chapter}`} />
          }
        >
          <BookOpen className="size-4" />
          Ler {formatChapterRef(continueRef)}
        </Button>
        <Button
          type="button"
          size="lg"
          variant="outline"
          className="w-full"
          onClick={() => setQuickOpen(true)}
        >
          <Plus className="size-4" />
          Registrar Bíblia física
        </Button>
      </div>

      <QuickCheckinModal
        open={quickOpen}
        onOpenChange={setQuickOpen}
        preferredTranslation={preferredTranslation}
      />
    </>
  );
}
