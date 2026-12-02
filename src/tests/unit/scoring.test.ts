import { describe, expect, it } from "vitest";
import { computeLeaderboard, type CheckinInput, type MemberInput } from "@/lib/domain/scoring";

const MEMBERS: MemberInput[] = [
  { userId: "u1", displayName: "Ana", avatarUrl: null },
  { userId: "u2", displayName: "Bruno", avatarUrl: null },
];

describe("scoring — 3 regras de pontuação, teto diário, desempates e medalhas", () => {
  it("active_days exige dailyMinChapters para creditar 1 dia ativo", () => {
    const checkins: CheckinInput[] = [
      {
        userId: "u1",
        checkinDate: "2026-12-01",
        matchedChapters: [{ book: 43, chapter: 1 }],
        hasReflectionOrVerse: false,
      },
      {
        userId: "u1",
        checkinDate: "2026-12-01",
        matchedChapters: [{ book: 43, chapter: 2 }],
        hasReflectionOrVerse: false,
      },
      {
        userId: "u2",
        checkinDate: "2026-12-01",
        matchedChapters: [{ book: 43, chapter: 1 }], // apenas 1 de 2
        hasReflectionOrVerse: true,
      },
    ];

    const board = computeLeaderboard({
      members: MEMBERS,
      checkins,
      scoringMode: "active_days",
      dailyMinChapters: 2,
      todayInTz: "2026-12-01",
      scopeConfig: { kind: "books", bookNumbers: [43] },
    });

    expect(board[0].userId).toBe("u1");
    expect(board[0].activeDays).toBe(1);
    expect(board[0].score).toBe(1);
    expect(board[0].checkedInToday).toBe(true);

    expect(board[1].userId).toBe("u2");
    expect(board[1].activeDays).toBe(0);
    expect(board[1].score).toBe(0);
    expect(board[1].checkedInToday).toBe(false);
  });

  it("chapters_read soma capítulos válidos e usa streak como desempate", () => {
    const checkins: CheckinInput[] = [
      // Ana: 3 capítulos em 3 dias seguidos (streak 3)
      { userId: "u1", checkinDate: "2026-11-29", matchedChapters: [{ book: 20, chapter: 1 }], hasReflectionOrVerse: false },
      { userId: "u1", checkinDate: "2026-11-30", matchedChapters: [{ book: 20, chapter: 2 }], hasReflectionOrVerse: false },
      { userId: "u1", checkinDate: "2026-12-01", matchedChapters: [{ book: 20, chapter: 3 }], hasReflectionOrVerse: false },
      // Bruno: 3 capítulos num único dia (streak 1)
      {
        userId: "u2",
        checkinDate: "2026-12-01",
        matchedChapters: [
          { book: 20, chapter: 1 },
          { book: 20, chapter: 2 },
          { book: 20, chapter: 3 },
        ],
        hasReflectionOrVerse: false,
      },
    ];

    const board = computeLeaderboard({
      members: MEMBERS,
      checkins,
      scoringMode: "chapters_read",
      dailyMinChapters: 1,
      todayInTz: "2026-12-01",
      scopeConfig: { kind: "books", bookNumbers: [20] },
    });

    expect(board[0].userId).toBe("u1");
    expect(board[0].score).toBe(3);
    expect(board[0].currentStreak).toBe(3);
    expect(board[0].badges).toContain("streak_3");
    expect(board[1].userId).toBe("u2");
    expect(board[1].score).toBe(3);
  });

  it("bonus_points aplica teto diário (dailyChapterCap) + bônus de streak + bônus de reflexão", () => {
    const checkins: CheckinInput[] = [
      // Dia 1: 5 capítulos com reflexão (cap 3 → 30 pts + 5 reflexão = 35 pts, streak 1 sem bônus de streak)
      {
        userId: "u1",
        checkinDate: "2026-11-30",
        matchedChapters: [
          { book: 1, chapter: 1 },
          { book: 1, chapter: 2 },
          { book: 1, chapter: 3 },
          { book: 1, chapter: 4 },
          { book: 1, chapter: 5 },
        ],
        hasReflectionOrVerse: true,
      },
      // Dia 2 consecutivo: 2 capítulos com reflexão (20 pts + 5 streak + 5 reflexão = 30 pts)
      {
        userId: "u1",
        checkinDate: "2026-12-01",
        matchedChapters: [
          { book: 1, chapter: 6 },
          { book: 1, chapter: 7 },
        ],
        hasReflectionOrVerse: true,
      },
    ];

    const board = computeLeaderboard({
      members: [MEMBERS[0]],
      checkins,
      scoringMode: "bonus_points",
      scoringConfig: {
        pointsPerChapter: 10,
        dailyChapterCap: 3,
        streakBonus: 5,
        reflectionBonus: 5,
      },
      dailyMinChapters: 1,
      todayInTz: "2026-12-01",
      scopeConfig: { kind: "free_consistency" },
    });

    expect(board[0].score).toBe(65); // 35 + 30
    expect(board[0].totalChapters).toBe(7);
  });

  it("concede medalha scope_100 ao concluir 100% dos capítulos únicos do escopo", () => {
    const checkins: CheckinInput[] = [
      {
        userId: "u1",
        checkinDate: "2026-12-01",
        matchedChapters: [
          { book: 57, chapter: 1 }, // Filemom (1 capítulo)
        ],
        hasReflectionOrVerse: false,
      },
    ];

    const board = computeLeaderboard({
      members: [MEMBERS[0]],
      checkins,
      scoringMode: "active_days",
      dailyMinChapters: 1,
      todayInTz: "2026-12-01",
      scopeConfig: { kind: "books", bookNumbers: [57] },
    });

    expect(board[0].scopePercent).toBe(100);
    expect(board[0].badges).toContain("scope_100");
    expect(board[0].badges).toContain("first_checkin");
  });
});
