"use client";

import * as React from "react";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import type { ChapterRef } from "@/lib/bible/catalog";
import { Button } from "@/components/ui/button";
import { ResponsiveModal } from "@/components/ui/responsive-modal";
import { Separator } from "@/components/ui/separator";
import { CheckinPublishModal } from "./CheckinPublishModal";
import { PhysicalReadingForm } from "./PhysicalReadingForm";

interface QuickCheckinModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preferredTranslation?: string;
}

export function QuickCheckinModal({
  open,
  onOpenChange,
  preferredTranslation = "NVI",
}: QuickCheckinModalProps) {
  const [publishOpen, setPublishOpen] = React.useState(false);
  const [chaptersToPublish, setChaptersToPublish] = React.useState<
    ChapterRef[]
  >([]);

  return (
    <>
      <ResponsiveModal
        open={open}
        onOpenChange={onOpenChange}
        title="Registrar leitura"
        description="Registre sua leitura na Bíblia física ou abra o leitor integrado."
      >
        <div className="space-y-4">
          <PhysicalReadingForm
            onConfirmChapters={(chapters) => {
              setChaptersToPublish(chapters);
              onOpenChange(false);
              setPublishOpen(true);
            }}
          />

          <div className="flex items-center gap-3">
            <Separator className="flex-1" />
            <span className="text-xs text-muted-foreground">ou</span>
            <Separator className="flex-1" />
          </div>

          <Button
            variant="outline"
            className="w-full"
            onClick={() => onOpenChange(false)}
            render={<Link href="/biblia" />}
          >
            <BookOpen className="size-4" />
            Ler no leitor integrado do Semeia
          </Button>
        </div>
      </ResponsiveModal>

      <CheckinPublishModal
        open={publishOpen}
        onOpenChange={setPublishOpen}
        chapters={chaptersToPublish}
        translationCode={preferredTranslation}
        source="physical"
      />
    </>
  );
}
