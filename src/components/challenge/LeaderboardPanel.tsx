import { CheckCircle2, Flame, Trophy } from "lucide-react";
import type { LeaderboardEntry } from "@/lib/domain/scoring";
import type { ScoringMode } from "@/lib/supabase/database.types";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { StreakBadges } from "./StreakBadges";

interface LeaderboardPanelProps {
  entries: LeaderboardEntry[];
  scoringMode: ScoringMode;
  currentUserId: string;
}

function scoreUnit(mode: ScoringMode, value: number): string {
  if (mode === "active_days") return value === 1 ? "dia" : "dias";
  if (mode === "chapters_read") return value === 1 ? "cap." : "caps.";
  return "pts";
}

export function LeaderboardPanel({
  entries,
  scoringMode,
  currentUserId,
}: LeaderboardPanelProps) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Trophy className="size-4 text-streak" />
          Ranking ao vivo
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {entries.map((entry) => {
          const isMe = entry.userId === currentUserId;
          return (
            <div
              key={entry.userId}
              className={`rounded-2xl border p-3 space-y-2 ${
                isMe
                  ? "border-primary/40 bg-accent/30"
                  : "border-border/70 bg-card"
              }`}
            >
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                      entry.rank === 1
                        ? "bg-streak text-streak-foreground"
                        : "bg-secondary text-secondary-foreground"
                    }`}
                  >
                    {entry.rank}
                  </span>

                  <Avatar className="size-8 shrink-0">
                    {entry.avatarUrl ? (
                      <AvatarImage
                        src={entry.avatarUrl}
                        alt={entry.displayName}
                      />
                    ) : null}
                    <AvatarFallback>
                      {entry.displayName.slice(0, 1).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>

                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium flex items-center gap-1">
                      {entry.displayName}
                      {entry.checkedInToday ? (
                        <CheckCircle2
                          className="size-3.5 shrink-0 text-primary"
                          aria-label="Cumpriu a meta hoje"
                        />
                      ) : null}
                    </p>
                    <p className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
                      <span className="inline-flex items-center gap-0.5 text-foreground font-medium">
                        <Flame className="size-3 text-streak" />
                        {entry.currentStreak}d
                      </span>
                      <span>melhor: {entry.bestStreak}d</span>
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-base font-bold tabular-nums">
                    {entry.score}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {scoreUnit(scoringMode, entry.score)}
                  </p>
                </div>
              </div>

              {entry.scopePercent !== null ? (
                <div className="space-y-1">
                  <Progress value={entry.scopePercent} className="h-1.5" />
                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    {entry.uniqueScopeChapters}/{entry.scopeTotalChapters}{" "}
                    capítulos ({entry.scopePercent}%)
                  </p>
                </div>
              ) : null}

              {entry.badges.length > 0 ? (
                <StreakBadges badges={entry.badges} compact />
              ) : null}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
