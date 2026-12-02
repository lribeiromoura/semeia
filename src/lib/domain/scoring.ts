import type { ChapterRef } from "@/lib/bible/catalog";
import type { ScoringMode } from "@/lib/supabase/database.types";
import { calculateScopeProgress } from "./scope-matcher";
import { calendarDaysBetween, getPreviousCivilDate } from "./timezone";
import {
  bonusScoringConfigSchema,
  type BonusScoringConfig,
  type ScopeConfig,
} from "./validators";

export type BadgeCode =
  | "first_checkin"
  | "streak_3"
  | "streak_7"
  | "streak_14"
  | "streak_30"
  | "scope_50"
  | "scope_100";

export const BADGE_META: Record<
  BadgeCode,
  { label: string; description: string; emoji: string }
> = {
  first_checkin: {
    label: "Primeira Semente",
    description: "Concluiu o primeiro check-in no desafio",
    emoji: "🌱",
  },
  streak_3: {
    label: "3 Dias Firmes",
    description: "3 dias consecutivos cumprindo a meta",
    emoji: "🔥",
  },
  streak_7: {
    label: "Semana Constante",
    description: "7 dias seguidos na Palavra",
    emoji: "⚡",
  },
  streak_14: {
    label: "Quinzena Fiel",
    description: "14 dias consecutivos sem falhar",
    emoji: "🏅",
  },
  streak_30: {
    label: "Mês Inabalável",
    description: "30 dias consecutivos de leitura",
    emoji: "👑",
  },
  scope_50: {
    label: "Meio Caminho",
    description: "Alcançou 50% do escopo do desafio",
    emoji: "📖",
  },
  scope_100: {
    label: "Escopo Concluído",
    description: "Completou 100% dos capítulos do desafio",
    emoji: "🏆",
  },
};

export interface MemberInput {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
}

export interface CheckinInput {
  userId: string;
  checkinDate: string; // YYYY-MM-DD in challenge timezone
  matchedChapters: ChapterRef[];
  hasReflectionOrVerse: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  score: number;
  activeDays: number;
  totalChapters: number;
  todayChapters: number;
  uniqueScopeChapters: number;
  scopeTotalChapters: number | null;
  scopePercent: number | null;
  currentStreak: number;
  bestStreak: number;
  checkedInToday: boolean;
  badges: BadgeCode[];
}

export function calculateStreaks(
  completedDates: string[],
  todayInTz: string
): { currentStreak: number; bestStreak: number } {
  const sorted = [...new Set(completedDates)].sort();
  if (sorted.length === 0) {
    return { currentStreak: 0, bestStreak: 0 };
  }

  let bestStreak = 1;
  let running = 1;

  for (let i = 1; i < sorted.length; i++) {
    const diff = calendarDaysBetween(sorted[i - 1], sorted[i]);
    if (diff === 1) {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else if (diff > 1) {
      running = 1;
    }
  }

  const yesterdayInTz = getPreviousCivilDate(todayInTz);
  const dateSet = new Set(sorted);

  let anchor: string | null = null;
  if (dateSet.has(todayInTz)) {
    anchor = todayInTz;
  } else if (dateSet.has(yesterdayInTz)) {
    anchor = yesterdayInTz;
  }

  let currentStreak = 0;
  let cursor = anchor;
  while (cursor && dateSet.has(cursor)) {
    currentStreak += 1;
    cursor = getPreviousCivilDate(cursor);
  }

  return { currentStreak, bestStreak };
}

function computeBonusPoints(
  checkinsByDate: Map<
    string,
    { chaptersCount: number; hasReflectionOrVerse: boolean }
  >,
  dailyMinChapters: number,
  rawConfig?: Partial<BonusScoringConfig>
): number {
  const cfg = bonusScoringConfigSchema.parse(rawConfig ?? {});
  const sortedDates = Array.from(checkinsByDate.keys()).sort();

  let totalPoints = 0;
  let consecutiveActiveDays = 0;
  let prevCompletedDate: string | null = null;

  for (const date of sortedDates) {
    const day = checkinsByDate.get(date)!;
    const cappedChapters = Math.min(day.chaptersCount, cfg.dailyChapterCap);
    totalPoints += cappedChapters * cfg.pointsPerChapter;

    if (day.hasReflectionOrVerse) {
      totalPoints += cfg.reflectionBonus;
    }

    if (day.chaptersCount >= dailyMinChapters) {
      if (
        prevCompletedDate &&
        calendarDaysBetween(prevCompletedDate, date) === 1
      ) {
        consecutiveActiveDays += 1;
      } else {
        consecutiveActiveDays = 1;
      }
      prevCompletedDate = date;

      if (consecutiveActiveDays >= 2) {
        totalPoints += cfg.streakBonus;
      }
    }
  }

  return totalPoints;
}

export function computeLeaderboard(params: {
  members: MemberInput[];
  checkins: CheckinInput[];
  scoringMode: ScoringMode;
  scoringConfig?: Partial<BonusScoringConfig>;
  dailyMinChapters: number;
  todayInTz: string;
  scopeConfig: ScopeConfig;
}): LeaderboardEntry[] {
  const {
    members,
    checkins,
    scoringMode,
    scoringConfig,
    dailyMinChapters,
    todayInTz,
    scopeConfig,
  } = params;

  const checkinsByUser = new Map<string, CheckinInput[]>();
  for (const c of checkins) {
    const arr = checkinsByUser.get(c.userId) ?? [];
    arr.push(c);
    checkinsByUser.set(c.userId, arr);
  }

  const entries: Omit<LeaderboardEntry, "rank">[] = members.map((member) => {
    const userCheckins = checkinsByUser.get(member.userId) ?? [];

    const dayMap = new Map<
      string,
      { chaptersCount: number; hasReflectionOrVerse: boolean }
    >();
    const allChapters: ChapterRef[] = [];

    for (const c of userCheckins) {
      const existing = dayMap.get(c.checkinDate) ?? {
        chaptersCount: 0,
        hasReflectionOrVerse: false,
      };
      existing.chaptersCount += c.matchedChapters.length;
      existing.hasReflectionOrVerse =
        existing.hasReflectionOrVerse || c.hasReflectionOrVerse;
      dayMap.set(c.checkinDate, existing);

      allChapters.push(...c.matchedChapters);
    }

    const completedDates: string[] = [];
    for (const [date, info] of dayMap.entries()) {
      if (info.chaptersCount >= dailyMinChapters) {
        completedDates.push(date);
      }
    }

    const activeDays = completedDates.length;
    const totalChapters = allChapters.length;
    const todayChapters = dayMap.get(todayInTz)?.chaptersCount ?? 0;
    const checkedInToday = todayChapters >= dailyMinChapters;

    const { currentStreak, bestStreak } = calculateStreaks(
      completedDates,
      todayInTz
    );

    const scopeProgress = calculateScopeProgress(allChapters, scopeConfig);

    let score = 0;
    if (scoringMode === "active_days") {
      score = activeDays;
    } else if (scoringMode === "chapters_read") {
      score = totalChapters;
    } else {
      score = computeBonusPoints(dayMap, dailyMinChapters, scoringConfig);
    }

    const badges: BadgeCode[] = [];
    if (userCheckins.length > 0) badges.push("first_checkin");
    if (bestStreak >= 3) badges.push("streak_3");
    if (bestStreak >= 7) badges.push("streak_7");
    if (bestStreak >= 14) badges.push("streak_14");
    if (bestStreak >= 30) badges.push("streak_30");
    if (scopeProgress.percent !== null && scopeProgress.percent >= 50) {
      badges.push("scope_50");
    }
    if (scopeProgress.percent !== null && scopeProgress.percent >= 100) {
      badges.push("scope_100");
    }

    return {
      userId: member.userId,
      displayName: member.displayName || "Participante",
      avatarUrl: member.avatarUrl,
      score,
      activeDays,
      totalChapters,
      todayChapters,
      uniqueScopeChapters: scopeProgress.uniqueChapters,
      scopeTotalChapters: scopeProgress.totalChapters,
      scopePercent: scopeProgress.percent,
      currentStreak,
      bestStreak,
      checkedInToday,
      badges,
    };
  });

  entries.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.currentStreak !== a.currentStreak) {
      return b.currentStreak - a.currentStreak;
    }
    if (b.totalChapters !== a.totalChapters) {
      return b.totalChapters - a.totalChapters;
    }
    return a.displayName.localeCompare(b.displayName, "pt-BR");
  });

  return entries.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
  }));
}
