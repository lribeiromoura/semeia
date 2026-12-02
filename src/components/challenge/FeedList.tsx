"use client";

import * as React from "react";
import { BookMarked, BookOpen, MessageCircle, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { formatChapterList, type ChapterRef } from "@/lib/bible/catalog";
import type { ReactionType, ReadingSource } from "@/lib/supabase/database.types";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Hitbox } from "@/components/ui/hitbox";
import { CommentsModal } from "./CommentsModal";

export interface FeedItem {
  id: string;
  challengeId: string;
  userId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  checkinDate: string;
  chapters: ChapterRef[];
  chaptersCount: number;
  source: ReadingSource;
  translationCode: string;
  highlightedVerseRef: string | null;
  highlightedVerseText: string | null;
  reflection: string | null;
  photoUrl: string | null;
  createdAt: string;
  reactionCounts: Record<ReactionType, number>;
  myReactions: ReactionType[];
  commentsCount: number;
}

const REACTIONS: { type: ReactionType; emoji: string; label: string }[] = [
  { type: "amen", emoji: "🙏", label: "Amém" },
  { type: "fire", emoji: "🔥", label: "Ofensiva" },
  { type: "heart", emoji: "❤️", label: "Curti" },
  { type: "insight", emoji: "💡", label: "Edificante" },
];

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "agora";
  if (mins < 60) return `há ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `há ${days} d`;
  return new Date(iso).toLocaleDateString("pt-BR");
}

export function FeedList({
  initialItems,
  initialNextCursor,
  challengeId,
}: {
  initialItems: FeedItem[];
  initialNextCursor: string | null;
  challengeId: string;
}) {
  const [items, setItems] = React.useState<FeedItem[]>(initialItems);
  const [nextCursor, setNextCursor] = React.useState<string | null>(
    initialNextCursor
  );
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [activeCommentsCheckinId, setActiveCommentsCheckinId] = React.useState<
    string | null
  >(null);

  async function handleToggleReaction(
    checkinId: string,
    reactionType: ReactionType
  ) {
    // Optimistic UI update
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== checkinId) return item;
        const alreadyActive = item.myReactions.includes(reactionType);
        const nextMy = alreadyActive
          ? item.myReactions.filter((r) => r !== reactionType)
          : [...item.myReactions, reactionType];
        const nextCounts = {
          ...item.reactionCounts,
          [reactionType]: Math.max(
            0,
            (item.reactionCounts[reactionType] ?? 0) + (alreadyActive ? -1 : 1)
          ),
        };
        return {
          ...item,
          myReactions: nextMy,
          reactionCounts: nextCounts,
        };
      })
    );

    try {
      const res = await fetch(`/api/checkins/${checkinId}/reactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reactionType }),
      });
      if (!res.ok) {
        throw new Error("failed");
      }
      const data = await res.json();
      setItems((prev) =>
        prev.map((item) =>
          item.id === checkinId
            ? { ...item, reactionCounts: data.counts }
            : item
        )
      );
    } catch {
      toast.error("Não foi possível atualizar sua reação.");
    }
  }

  async function handleLoadMore() {
    if (!nextCursor) return;
    setLoadingMore(true);
    try {
      const res = await fetch(
        `/api/challenges/${challengeId}/feed?cursor=${encodeURIComponent(
          nextCursor
        )}`
      );
      const data = await res.json();
      setItems((prev) => [...prev, ...(data.items ?? [])]);
      setNextCursor(data.nextCursor ?? null);
    } finally {
      setLoadingMore(false);
    }
  }

  if (items.length === 0) {
    return (
      <Empty className="rounded-3xl border border-dashed border-border py-12">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Sparkles className="size-5 text-primary" />
          </EmptyMedia>
          <EmptyTitle>Nenhum check-in publicado ainda</EmptyTitle>
          <EmptyDescription>
            Conclua uma leitura no leitor ou registre sua Bíblia física para
            inaugurar o feed do grupo.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="space-y-4">
      {items.map((item) => (
        <Card key={item.id} className="overflow-hidden">
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar className="size-10 shrink-0">
                  {item.authorAvatarUrl ? (
                    <AvatarImage
                      src={item.authorAvatarUrl}
                      alt={item.authorName}
                    />
                  ) : null}
                  <AvatarFallback>
                    {item.authorName.slice(0, 1).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    {item.authorName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatRelativeTime(item.createdAt)} ·{" "}
                    {formatChapterList(item.chapters)}
                  </p>
                </div>
              </div>

              <Badge variant="secondary" className="shrink-0">
                {item.source === "in_app" ? (
                  <>
                    <BookOpen className="mr-1 size-3" />
                    No app
                  </>
                ) : (
                  <>
                    <BookMarked className="mr-1 size-3" />
                    Bíblia física
                  </>
                )}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="space-y-3.5">
            {item.highlightedVerseRef && item.highlightedVerseText ? (
              <blockquote className="rounded-2xl border-l-3 border-primary bg-accent/35 px-4 py-3 space-y-1">
                <p className="font-serif text-sm italic leading-relaxed text-foreground">
                  “{item.highlightedVerseText}”
                </p>
                <footer className="text-xs font-semibold text-primary">
                  — {item.highlightedVerseRef}
                </footer>
              </blockquote>
            ) : null}

            {item.reflection ? (
              <p className="text-sm leading-relaxed text-foreground whitespace-pre-line">
                {item.reflection}
              </p>
            ) : null}

            {item.photoUrl ? (
              <div className="overflow-hidden rounded-2xl border border-border/70">
                <img
                  src={item.photoUrl}
                  alt={`Foto do check-in de ${item.authorName}`}
                  className="max-h-96 w-full object-cover"
                  loading="lazy"
                />
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {REACTIONS.map((r) => {
                  const active = item.myReactions.includes(r.type);
                  const count = item.reactionCounts[r.type] ?? 0;
                  return (
                    <Hitbox key={r.type}>
                      <button
                        type="button"
                        aria-label={r.label}
                        aria-pressed={active}
                        onClick={() => handleToggleReaction(item.id, r.type)}
                        className={`inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-colors ${
                          active
                            ? "border-primary/40 bg-accent text-accent-foreground"
                            : "border-border/80 bg-secondary/40 text-muted-foreground hover:bg-secondary hover:text-foreground"
                        }`}
                      >
                        <span aria-hidden="true">{r.emoji}</span>
                        {count > 0 ? (
                          <span className="tabular-nums">{count}</span>
                        ) : null}
                      </button>
                    </Hitbox>
                  );
                })}
              </div>

              <Hitbox>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setActiveCommentsCheckinId(item.id)}
                >
                  <MessageCircle className="size-4" />
                  <span className="tabular-nums">{item.commentsCount}</span>
                </Button>
              </Hitbox>
            </div>
          </CardContent>
        </Card>
      ))}

      {nextCursor ? (
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={loadingMore}
          onClick={handleLoadMore}
        >
          {loadingMore ? "Carregando..." : "Ver check-ins anteriores"}
        </Button>
      ) : null}

      <CommentsModal
        checkinId={activeCommentsCheckinId}
        onClose={() => setActiveCommentsCheckinId(null)}
        onCountChange={(id, delta) => {
          setItems((prev) =>
            prev.map((item) =>
              item.id === id
                ? {
                    ...item,
                    commentsCount: Math.max(0, item.commentsCount + delta),
                  }
                : item
            )
          );
        }}
      />
    </div>
  );
}
