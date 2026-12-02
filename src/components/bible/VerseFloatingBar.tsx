"use client";

import { CheckCircle2, Copy, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Hitbox } from "@/components/ui/hitbox";

interface VerseFloatingBarProps {
  selectedRefLabel: string;
  onAttachToCheckin: () => void;
  onCopy: () => void;
  onClear: () => void;
}

export function VerseFloatingBar({
  selectedRefLabel,
  onAttachToCheckin,
  onCopy,
  onClear,
}: VerseFloatingBarProps) {
  return (
    <div className="fixed inset-x-0 bottom-20 z-30 mx-auto w-[calc(100%-2rem)] max-w-xl pb-safe lg:bottom-6">
      <div className="flex items-center justify-between gap-2 rounded-3xl border border-primary/25 bg-popover/95 px-3.5 py-2.5 shadow-lg backdrop-blur-md">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-primary">
            {selectedRefLabel}
          </p>
          <p className="text-[11px] text-muted-foreground">
            Toque para anexar ao check-in
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            size="sm"
            onClick={onAttachToCheckin}
          >
            <CheckCircle2 className="size-3.5" />
            Anexar
          </Button>
          <Hitbox>
            <Button
              type="button"
              size="icon-sm"
              variant="secondary"
              aria-label="Copiar versículo"
              onClick={onCopy}
            >
              <Copy className="size-3.5" />
            </Button>
          </Hitbox>
          <Hitbox>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label="Limpar seleção"
              onClick={onClear}
            >
              <X className="size-3.5" />
            </Button>
          </Hitbox>
        </div>
      </div>
    </div>
  );
}
