"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import {
  formatChapterList,
  type ChapterRef,
} from "@/lib/bible/catalog";
import { getMatchedChaptersForChallenge } from "@/lib/domain/scope-matcher";
import { scopeConfigSchema } from "@/lib/domain/validators";
import type { ChallengeRow, ReadingSource } from "@/lib/supabase/database.types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { ResponsiveModal } from "@/components/ui/responsive-modal";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { PhotoUploader } from "./PhotoUploader";

interface ActiveChallengeOption extends ChallengeRow {
  status: "upcoming" | "active" | "ended";
}

interface CheckinPublishModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  chapters: ChapterRef[];
  translationCode: string;
  source: ReadingSource;
  highlightedVerseRef?: string | null;
  highlightedVerseText?: string | null;
  onSuccess?: () => void;
}

export function CheckinPublishModal({
  open,
  onOpenChange,
  chapters,
  translationCode,
  source,
  highlightedVerseRef,
  highlightedVerseText,
  onSuccess,
}: CheckinPublishModalProps) {
  const router = useRouter();
  const [loadingChallenges, setLoadingChallenges] = React.useState(false);
  const [compatibleChallenges, setCompatibleChallenges] = React.useState<
    ActiveChallengeOption[]
  >([]);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [reflection, setReflection] = React.useState("");
  const [photoFile, setPhotoFile] = React.useState<File | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open || chapters.length === 0) return;

    let cancelled = false;
    setLoadingChallenges(true);

    fetch("/api/challenges")
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        const all = (data.challenges ?? []) as ActiveChallengeOption[];
        const activeCompatible = all.filter((c) => {
          if (c.status !== "active") return false;
          const parsed = scopeConfigSchema.safeParse(c.scope_config);
          const scope = parsed.success
            ? parsed.data
            : ({ kind: "free_consistency" } as const);
          return getMatchedChaptersForChallenge(chapters, scope).length > 0;
        });
        setCompatibleChallenges(activeCompatible);
        setSelectedIds(activeCompatible.map((c) => c.id));
      })
      .catch(() => {
        if (!cancelled) setCompatibleChallenges([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingChallenges(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, chapters]);

  function toggleChallenge(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handlePublish() {
    if (chapters.length === 0) return;
    setSubmitting(true);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        toast.error("Sessão expirada. Faça login novamente.");
        return;
      }

      const targetChallenges = [];

      for (const challengeId of selectedIds) {
        let photoPath: string | null = null;
        if (photoFile) {
          const ext = photoFile.name.split(".").pop()?.toLowerCase() || "webp";
          const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
          const candidatePath = `${challengeId}/${user.id}/${fileName}`;
          const { error: uploadErr } = await supabase.storage
            .from("checkin-photos")
            .upload(candidatePath, photoFile, { upsert: false });

          if (!uploadErr) {
            photoPath = candidatePath;
          }
        }

        targetChallenges.push({
          challengeId,
          highlightedVerseRef: highlightedVerseRef ?? null,
          highlightedVerseText: highlightedVerseText ?? null,
          reflection: reflection.trim() || null,
          photoPath,
        });
      }

      const res = await fetch("/api/readings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chapters,
          translationCode,
          source,
          targetChallenges,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Não foi possível publicar.");
        return;
      }

      const publishedCount = (data.publishedCheckins ?? []).length;
      if (publishedCount > 0) {
        toast.success(
          `Leitura salva e check-in publicado em ${publishedCount} ${
            publishedCount === 1 ? "desafio" : "desafios"
          }!`
        );
      } else {
        toast.success("Leitura salva no seu histórico pessoal!");
      }

      setReflection("");
      setPhotoFile(null);
      onOpenChange(false);
      onSuccess?.();
      router.refresh();
    } catch {
      toast.error("Erro inesperado ao registrar leitura.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      title="Concluir leitura e publicar check-in"
      description={`Referência: ${formatChapterList(chapters)} (${translationCode})`}
      footer={
        <Button
          type="button"
          size="lg"
          className="w-full"
          disabled={submitting}
          onClick={handlePublish}
        >
          {submitting ? (
            <>
              <Spinner />
              Publicando...
            </>
          ) : selectedIds.length > 0 ? (
            <>
              <CheckCircle2 className="size-4" />
              Publicar em {selectedIds.length}{" "}
              {selectedIds.length === 1 ? "desafio" : "desafios"}
            </>
          ) : (
            "Salvar apenas no meu histórico"
          )}
        </Button>
      }
    >
      <div className="space-y-4">
        {highlightedVerseRef && highlightedVerseText ? (
          <div className="rounded-2xl border border-primary/25 bg-accent/40 p-3.5 space-y-1">
            <p className="text-xs font-semibold text-primary">
              Versículo destacado · {highlightedVerseRef}
            </p>
            <p className="font-serif text-sm italic leading-relaxed text-foreground">
              “{highlightedVerseText}”
            </p>
          </div>
        ) : null}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">Desafios compatíveis ativos</p>
            {compatibleChallenges.length > 0 ? (
              <Badge variant="secondary">
                {selectedIds.length}/{compatibleChallenges.length} selecionados
              </Badge>
            ) : null}
          </div>

          {loadingChallenges ? (
            <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
              <Spinner />
              Verificando desafios compatíveis...
            </div>
          ) : compatibleChallenges.length === 0 ? (
            <div className="rounded-2xl bg-secondary/50 p-3.5 text-xs text-muted-foreground">
              Nenhum desafio ativo compatível com este capítulo agora — sua
              leitura será salva normalmente no seu histórico pessoal.
            </div>
          ) : (
            <div className="space-y-2">
              {compatibleChallenges.map((c) => {
                const checked = selectedIds.includes(c.id);
                return (
                  <label
                    key={c.id}
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border/80 px-3.5 py-2.5 transition-colors hover:bg-secondary/40"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => toggleChallenge(c.id)}
                      />
                      <span className="truncate text-sm font-medium">
                        {c.title}
                      </span>
                    </div>
                    <Sparkles className="size-4 shrink-0 text-streak" />
                  </label>
                );
              })}
            </div>
          )}
        </div>

        <Field>
          <FieldLabel htmlFor="checkin-reflection">
            Reflexão curta (opcional)
          </FieldLabel>
          <Textarea
            id="checkin-reflection"
            rows={3}
            maxLength={500}
            placeholder="O que mais falou ao seu coração nesta leitura?"
            value={reflection}
            onChange={(e) => setReflection(e.target.value)}
          />
          <FieldDescription>{reflection.length}/500 caracteres</FieldDescription>
        </Field>

        <PhotoUploader file={photoFile} onChange={setPhotoFile} />
      </div>
    </ResponsiveModal>
  );
}
