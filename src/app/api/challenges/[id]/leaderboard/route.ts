import { NextResponse } from "next/server";
import { requireApprovedUser } from "@/lib/security/access";
import { apiError } from "@/lib/api/responses";
import { computeLeaderboard } from "@/lib/domain/scoring";
import { getCivilDateInTimezone } from "@/lib/domain/timezone";
import {
  bonusScoringConfigSchema,
  isValidUuid,
  scopeConfigSchema,
} from "@/lib/domain/validators";
import { createSignedUrlsMap } from "@/lib/supabase/storage";
import type { ChapterRef } from "@/lib/bible/catalog";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApprovedUser("Faça login para ver o ranking.");
  if (!auth.ok) return auth.response;

  const { supabase } = auth;
  const { id } = await context.params;

  if (!isValidUuid(id)) {
    return apiError("INVALID_ID", "Identificador de desafio inválido.", 400);
  }

  const { data: challenge, error: chError } = await supabase
    .from("challenges")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (chError || !challenge) {
    return apiError(
      "NOT_FOUND",
      "Desafio não encontrado ou acesso restrito a membros.",
      404
    );
  }

  const [{ data: memberRows }, { data: checkinRows }] = await Promise.all([
    supabase
      .from("challenge_members")
      .select("user_id, role, profiles(id, display_name, avatar_path)")
      .eq("challenge_id", id),
    supabase
      .from("challenge_checkins")
      .select(
        "user_id, checkin_date, matched_chapters_json, highlighted_verse_ref, reflection"
      )
      .eq("challenge_id", id),
  ]);

  const avatarPaths = (memberRows ?? []).map((row) => {
    const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    return profile?.avatar_path ?? null;
  });

  const avatarUrlMap = await createSignedUrlsMap(
    supabase,
    "avatars",
    avatarPaths
  );

  const members = (memberRows ?? []).map((row) => {
    const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    const path = profile?.avatar_path ?? null;
    return {
      userId: row.user_id,
      displayName: profile?.display_name || "Participante",
      avatarUrl: path ? avatarUrlMap.get(path) ?? null : null,
    };
  });

  const checkins = (checkinRows ?? []).map((row) => ({
    userId: row.user_id,
    checkinDate: row.checkin_date,
    matchedChapters: (row.matched_chapters_json ?? []) as ChapterRef[],
    hasReflectionOrVerse: Boolean(
      (row.reflection && row.reflection.trim().length > 0) ||
        (row.highlighted_verse_ref && row.highlighted_verse_ref.trim().length > 0)
    ),
  }));

  const parsedScope = scopeConfigSchema.safeParse(challenge.scope_config);
  const scopeConfig = parsedScope.success
    ? parsedScope.data
    : ({ kind: "free_consistency" } as const);

  const parsedScoring = bonusScoringConfigSchema.partial().safeParse(
    challenge.scoring_config ?? {}
  );

  const todayInChallengeTz = getCivilDateInTimezone(
    new Date(),
    challenge.timezone
  );

  const entries = computeLeaderboard({
    members,
    checkins,
    scoringMode: challenge.scoring_mode,
    scoringConfig: parsedScoring.success ? parsedScoring.data : {},
    dailyMinChapters: challenge.daily_min_chapters,
    todayInTz: todayInChallengeTz,
    scopeConfig,
  });

  const totalCollectiveChapters = entries.reduce(
    (sum, e) => sum + e.totalChapters,
    0
  );

  const collectiveProgress = challenge.collective_goal_chapters
    ? {
        currentChapters: totalCollectiveChapters,
        targetChapters: challenge.collective_goal_chapters,
        percent: Number(
          Math.min(
            100,
            (totalCollectiveChapters / challenge.collective_goal_chapters) * 100
          ).toFixed(1)
        ),
      }
    : null;

  return NextResponse.json({
    challengeId: challenge.id,
    scoringMode: challenge.scoring_mode,
    todayInChallengeTz,
    collectiveProgress,
    entries,
  });
}
