"use client";

import * as React from "react";
import { Camera, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB (data-model.md checkin-photos)

interface PhotoUploaderProps {
  file: File | null;
  onChange: (file: File | null) => void;
}

export function PhotoUploader({ file, onChange }: PhotoUploaderProps) {
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function handleSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0];
    if (!selected) return;

    if (!ALLOWED_TYPES.includes(selected.type)) {
      toast.error("Formato inválido. Envie JPG, PNG ou WebP.");
      return;
    }

    if (selected.size > MAX_BYTES) {
      toast.error("A foto deve ter no máximo 5 MB.");
      return;
    }

    onChange(selected);
  }

  if (previewUrl) {
    return (
      <div className="relative overflow-hidden rounded-2xl border border-border">
        <img
          src={previewUrl}
          alt="Prévia da foto do check-in"
          className="max-h-56 w-full object-cover"
        />
        <Button
          type="button"
          size="icon-sm"
          variant="secondary"
          aria-label="Remover foto"
          className="absolute top-2 right-2 rounded-full"
          onClick={() => onChange(null)}
        >
          <X className="size-4" />
        </Button>
      </div>
    );
  }

  return (
    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-secondary/30 px-4 py-3 text-sm text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground">
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={handleSelect}
      />
      <Camera className="size-4 text-primary" />
      <span>Adicionar foto opcional (Bíblia aberta, café, anotações...)</span>
    </label>
  );
}
