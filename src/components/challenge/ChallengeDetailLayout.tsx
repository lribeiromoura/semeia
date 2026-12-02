"use client";

import * as React from "react";
import Link from "next/link";
import {
  BookOpen,
  Calendar,
  Flame,
  Plus,
  Settings,
  Share2,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import { formatChapterRef, type ChapterRef } from "@/lib/bible/catalog";
import type { LeaderboardEntry } from "@/lib/domain/scoring";
import type { ChallengeRow } from "@/lib/supabase/database.types";
import { QuickCheckinModal } from "@/components/checkin/QuickCheckinModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CHALLENGE_TYPE_LABELS, SCORING_MODE_LABELS } from "./ChallengeCard";
import { CollectiveGoalBar } from "./CollectiveGoalBar";
import { FeedList, type FeedItem } from "./FeedList";
import { LeaderboardPanel } from "./LeaderboardPanel";
import { StreakBadges } from "./StreakBadges";

interface ChallengeDetailLayoutProps {
  challenge: ChallengeRow;
  status: "upcoming" | "active" | "ended";
  todayInChallengeTz: string;
  currentUserId: string;
  preferredTranslation: string;
  nextSuggestedChapter: ChapterRef | null;
  collectiveProgress: {
    currentChapters: number;
    targetChapters: number;
    percent: number;
  } | null;
  leaderboard: LeaderboardEntry[];
  feedItems: FeedItem[];
  feedNextCursor: string | null;
}

export function ChallengeDetailLayout({
  challenge,
  status,
  todayInChallengeTz,
  currentUserId,
  preferredTranslation,
  nextSuggestedChapter,
  collectiveProgress,
  leaderboard,
  feedItems,
  feedNextCursor,
}: ChallengeDetailLayoutProps) {
  const [quickOpen, setQuickOpen] = React.useState(false);

  const myEntry = leaderboard.find((e) => e.userId === currentUserId);

  async function handleCopyInvite() {
    const url = `${window.location.origin}/invite/${challenge.invite_code}`;
    await navigator.clipboard.writeText(url);
    toast.success(`Link copiado! Código: ${challenge.invite_code}`);
  }

  const rulesCard = (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Regras do desafio</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2.5 text-sm text-muted-foreground">
        <p>
          <strong className="text-foreground">Modalidade:</strong>{" "}
          {CHALLENGE_TYPE_LABELS[challenge.challenge_type] ??
            challenge.challenge_type}
        </p>
        <p>
          <strong className="text-foreground">Pontuação:</strong>{" "}
          {SCORING_MODE_LABELS[challenge.scoring_mode] ??
            challenge.scoring_mode}
        </p>
        <p>
          <strong className="text-foreground">Meta diária:</strong> mínimo de{" "}
          {challenge.daily_min_chapters}{" "}
          {challenge.daily_min_chapters === 1 ? "capítulo" : "capítulos"} por
          dia
        </p>
        <p>
          <strong className="text-foreground">Período:</strong>{" "}
          {challenge.start_date.split("-").reverse().join("/")} até{" "}
          {challenge.end_date.split("-").reverse().join("/")}
        </p>
        <p>
          <strong className="text-foreground">Fuso horário estrito:</strong>{" "}
          {challenge.timezone} (sem check-in retroativo)
        </p>
        {myEntry && myEntry.badges.length > 0 ? (
          <div className="pt-2 space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Suas medalhas aqui
            </p>
            <StreakBadges badges={myEntry.badges} />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl border border-border/80 bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                variant={
                  status === "active"
                    ? "default"
                    : status === "upcoming"
                      ? "secondary"
                      : "outline"
                }
              >
                {status === "active"
                  ? "Ativo"
                  : status === "upcoming"
                    ? "Em breve"
                    : "Encerrado"}
              </Badge>
              <Badge variant="secondary">
                {CHALLENGE_TYPE_LABELS[challenge.challenge_type]}
              </Badge>
            </div>
            <h1 className="text-2xl font-bold tracking-tight">
              {challenge.title}
            </h1>
            {challenge.description ? (
              <p className="text-sm text-muted-foreground">
                {challenge.description}
              </p>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Copiar convite"
              onClick={handleCopyInvite}
            >
              <Share2 className="size-4" />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Configurações do desafio"
              render={
                <Link href={`/desafios/${challenge.id}/configuracoes`} />
              }
            >
              <Settings className="size-4" />
            </Button>
          </div>
        </div>

        {/* User Personal Quick Stats */}
        {myEntry ? (
          <div className="grid grid-cols-3 gap-2 rounded-2xl bg-secondary/45 p-3 text-center">
            <div>
              <p className="text-xs text-muted-foreground">Posição</p>
              <p className="text-lg font-bold tabular-nums flex items-center justify-center gap-1">
                <Trophy className="size-4 text-streak" />#{myEntry.rank}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Ofensiva</p>
              <p className="text-lg font-bold tabular-nums flex items-center justify-center gap-1">
                <Flame className="size-4 text-streak" />
                {myEntry.currentStreak}d
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Hoje</p>
              <p className="text-lg font-bold tabular-nums">
                {myEntry.todayChapters}/{challenge.daily_min_chapters}
              </p>
            </div>
          </div>
        ) : null}

        {collectiveProgress ? (
          <CollectiveGoalBar {...collectiveProgress} />
        ) : null}

        {status === "active" ? (
          <div className="flex flex-wrap gap-2">
            {nextSuggestedChapter ? (
              <Button
                className="flex-1"
                render={
                  <Link
                    href={`/biblia/${nextSuggestedChapter.book}/${nextSuggestedChapter.chapter}`}
                  />
                }
              >
                <BookOpen className="size-4" />
                Ler {formatChapterRef(nextSuggestedChapter)}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => setQuickOpen(true)}
            >
              <Plus className="size-4" />
              Registrar leitura física
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-2xl bg-secondary/50 px-3.5 py-2.5 text-xs text-muted-foreground">
            <Calendar className="size-4 shrink-0" />
            {status === "upcoming"
              ? `Este desafio começa em ${challenge.start_date
                  .split("-")
                  .reverse()
                  .join("/")}. Prepare sua Bíblia!`
              : "Desafio encerrado — confira o pódio final e o histórico do grupo."}
          </div>
        )}
      </div>

      {/* Mobile Tabs (< 1024px) */}
      <div className="lg:hidden">
        <Tabs defaultValue="feed">
          <TabsList className="w-full">
            <TabsTrigger value="feed">Feed ({feedItems.length})</TabsTrigger>
            <TabsTrigger value="ranking">
              Ranking ({leaderboard.length})
            </TabsTrigger>
            <TabsTrigger value="rules">Regras</TabsTrigger>
          </TabsList>

          <TabsContent value="feed" className="mt-4">
            <FeedList
              initialItems={feedItems}
              initialNextCursor={feedNextCursor}
              challengeId={challenge.id}
              currentUserId={currentUserId}
              todayInChallengeTz={todayInChallengeTz}
            />
          </TabsContent>

          <TabsContent value="ranking" className="mt-4">
            <LeaderboardPanel
              entries={leaderboard}
              scoringMode={challenge.scoring_mode}
              currentUserId={currentUserId}
            />
          </TabsContent>

          <TabsContent value="rules" className="mt-4">
            {rulesCard}
          </TabsContent>
        </Tabs>
      </div>

      {/* Desktop 2-Column Contextual Layout (>= 1024px: 680px feed + 340px sticky side panel) */}
      <div className="hidden lg:grid lg:grid-cols-[minmax(0,680px)_340px] lg:items-start lg:gap-6">
        <section className="min-w-0 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Feed do grupo
          </h2>
          <FeedList
            initialItems={feedItems}
            initialNextCursor={feedNextCursor}
            challengeId={challenge.id}
            currentUserId={currentUserId}
            todayInChallengeTz={todayInChallengeTz}
          />
        </section>

        <aside className="sticky top-6 space-y-4">
          <LeaderboardPanel
            entries={leaderboard}
            scoringMode={challenge.scoring_mode}
            currentUserId={currentUserId}
          />
          {rulesCard}
        </aside>
      </div>

      <QuickCheckinModal
        open={quickOpen}
        onOpenChange={setQuickOpen}
        preferredTranslation={preferredTranslation}
      />
    </div>
  );
}
