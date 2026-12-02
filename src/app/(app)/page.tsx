import Link from "next/link";
import { redirect } from "next/navigation";
import {
  BookMarked,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Flame,
  Plus,
  Trophy,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { normalizeTranslationCode } from "@/lib/bible/types";
import {
  formatChapterList,
  getAdjacentChapters,
  type ChapterRef,
} from "@/lib/bible/catalog";
import { calculateStreaks, type BadgeCode } from "@/lib/domain/scoring";
import {
  DEFAULT_TIMEZONE,
  getChallengeStatus,
  getCivilDateInTimezone,
} from "@/lib/domain/timezone";
import type { ChallengeRow, ReadingLogRow } from "@/lib/supabase/database.types";
import { StreakBadges } from "@/components/challenge/StreakBadges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { HomeQuickActionsClient } from "./HomeQuickActionsClient";

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const [{ data: profile }, { data: memberships }, { data: readingLogs }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("display_name, preferred_translation")
        .eq("id", user.id)
        .single(),
      supabase
        .from("challenge_members")
        .select("challenge_id")
        .eq("user_id", user.id),
      supabase
        .from("reading_logs")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

  const challengeIds = (memberships ?? []).map((m) => m.challenge_id);
  const [{ data: challengesRaw }, { data: myCheckinsRaw }] =
    challengeIds.length > 0
      ? await Promise.all([
          supabase
            .from("challenges")
            .select("*")
            .in("id", challengeIds)
            .order("created_at", { ascending: false }),
          supabase
            .from("challenge_checkins")
            .select("challenge_id, checkin_date, matched_chapters_count")
            .eq("user_id", user.id)
            .in("challenge_id", challengeIds),
        ])
      : [{ data: [] }, { data: [] }];

  const logs = (readingLogs ?? []) as ReadingLogRow[];
  const totalChaptersRead = logs.reduce((sum, l) => sum + l.chapters_count, 0);

  const todayBr = getCivilDateInTimezone(new Date(), DEFAULT_TIMEZONE);
  const personalDates = logs.map((l) =>
    getCivilDateInTimezone(new Date(l.created_at), DEFAULT_TIMEZONE)
  );
  const personalStreaks = calculateStreaks(personalDates, todayBr);

  const personalBadges: BadgeCode[] = [];
  if (logs.length > 0) personalBadges.push("first_checkin");
  if (personalStreaks.bestStreak >= 3) personalBadges.push("streak_3");
  if (personalStreaks.bestStreak >= 7) personalBadges.push("streak_7");
  if (personalStreaks.bestStreak >= 14) personalBadges.push("streak_14");
  if (personalStreaks.bestStreak >= 30) personalBadges.push("streak_30");

  let continueRef: ChapterRef = { book: 43, chapter: 1 };
  if (logs.length > 0 && logs[0].chapters_json.length > 0) {
    const last = logs[0].chapters_json[logs[0].chapters_json.length - 1];
    continueRef = getAdjacentChapters(last).next ?? last;
  }

  const activeChallenges = ((challengesRaw ?? []) as ChallengeRow[])
    .map((c) => {
      const todayInTz = getCivilDateInTimezone(new Date(), c.timezone);
      const status = getChallengeStatus(c.start_date, c.end_date, todayInTz);
      const todayCount = (myCheckinsRaw ?? [])
        .filter((ck) => ck.challenge_id === c.id && ck.checkin_date === todayInTz)
        .reduce((s, ck) => s + ck.matched_chapters_count, 0);
      return {
        ...c,
        status,
        todayCount,
        doneToday: todayCount >= c.daily_min_chapters,
      };
    })
    .filter((c) => c.status === "active");

  // Group personal reading history by date in America/Sao_Paulo
  const historyByDate = new Map<string, ReadingLogRow[]>();
  for (const log of logs) {
    const dateKey = getCivilDateInTimezone(
      new Date(log.created_at),
      DEFAULT_TIMEZONE
    );
    const list = historyByDate.get(dateKey) ?? [];
    list.push(log);
    historyByDate.set(dateKey, list);
  }

  const firstName = (profile?.display_name || "Amigo").split(" ")[0];

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground">Paz, {firstName}!</p>
        <h1 className="text-2xl font-bold tracking-tight">Seu progresso</h1>
      </header>

      {/* Personal Stats Summary */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="p-4 text-center">
          <p className="text-xs text-muted-foreground">Ofensiva</p>
          <p className="mt-1 flex items-center justify-center gap-1 text-2xl font-bold tabular-nums">
            <Flame className="size-5 text-streak" />
            {personalStreaks.currentStreak}
          </p>
          <p className="text-[11px] text-muted-foreground">dias seguidos</p>
        </Card>
        <Card className="p-4 text-center">
          <p className="text-xs text-muted-foreground">Recorde</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">
            {personalStreaks.bestStreak}
          </p>
          <p className="text-[11px] text-muted-foreground">melhor streak</p>
        </Card>
        <Card className="p-4 text-center">
          <p className="text-xs text-muted-foreground">Capítulos</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">
            {totalChaptersRead}
          </p>
          <p className="text-[11px] text-muted-foreground">lidos</p>
        </Card>
      </div>

      <HomeQuickActionsClient
        continueRef={continueRef}
        preferredTranslation={normalizeTranslationCode(
          profile?.preferred_translation
        )}
      />

      {personalBadges.length > 0 ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Medalhas conquistadas</CardTitle>
          </CardHeader>
          <CardContent>
            <StreakBadges badges={personalBadges} />
          </CardContent>
        </Card>
      ) : null}

      {/* Today's Active Challenges */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Desafios ativos hoje</h2>
          <Button variant="ghost" size="sm" render={<Link href="/desafios" />}>
            Ver todos
          </Button>
        </div>

        {activeChallenges.length === 0 ? (
          <Empty className="rounded-3xl border border-dashed border-border py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Trophy className="size-5 text-primary" />
              </EmptyMedia>
              <EmptyTitle>Nenhum desafio ativo ainda</EmptyTitle>
              <EmptyDescription>
                Crie um desafio com seus amigos ou entre por um link de convite.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button render={<Link href="/desafios/novo" />}>
                <Plus className="size-4" />
                Criar primeiro desafio
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <div className="space-y-2.5">
            {activeChallenges.map((c) => (
              <Link
                key={c.id}
                href={`/desafios/${c.id}`}
                className="flex items-center justify-between gap-3 rounded-3xl border border-border/80 bg-card p-4 transition-colors hover:border-primary/40"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="truncate font-semibold text-sm">{c.title}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    Hoje: {c.todayCount}/{c.daily_min_chapters}{" "}
                    {c.daily_min_chapters === 1 ? "capítulo" : "capítulos"}
                  </p>
                </div>
                {c.doneToday ? (
                  <Badge variant="default" className="shrink-0">
                    <CheckCircle2 className="mr-1 size-3" />
                    Feito hoje
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="shrink-0">
                    Pendente
                  </Badge>
                )}
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Personal Reading History Grouped by Date */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <CalendarDays className="size-4 text-primary" />
          Histórico pessoal de leituras
        </h2>

        {historyByDate.size === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Sua jornada começa hoje
              </CardTitle>
              <CardDescription>
                Toda leitura registrada (no app ou na Bíblia física) aparece
                aqui agrupada por data.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <div className="space-y-4">
            {Array.from(historyByDate.entries()).map(([dateKey, dayLogs]) => (
              <div key={dateKey} className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {dateKey === todayBr
                    ? "Hoje"
                    : dateKey.split("-").reverse().join("/")}
                </p>
                <div className="space-y-2">
                  {dayLogs.map((log) => {
                    const firstRef = log.chapters_json[0];
                    return (
                      <Link
                        key={log.id}
                        href={
                          firstRef
                            ? `/biblia/${firstRef.book}/${firstRef.chapter}`
                            : "/biblia"
                        }
                        className="flex items-center justify-between gap-3 rounded-2xl border border-border/70 bg-card px-4 py-3 text-sm transition-colors hover:border-primary/40"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {log.source === "in_app" ? (
                            <BookOpen className="size-4 shrink-0 text-primary" />
                          ) : (
                            <BookMarked className="size-4 shrink-0 text-streak" />
                          )}
                          <span className="truncate font-medium">
                            {formatChapterList(log.chapters_json)}
                          </span>
                        </div>
                        <Badge variant="outline" className="shrink-0">
                          {log.translation_code}
                        </Badge>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
