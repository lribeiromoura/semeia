import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { apiError, handleZodError } from "@/lib/api/responses";
import { createReadingSchema, scopeConfigSchema } from "@/lib/domain/validators";
import { getMatchedChaptersForChallenge } from "@/lib/domain/scope-matcher";
import {
  getCivilDateInTimezone,
  isDateWithinRange,
} from "@/lib/domain/timezone";
import { ZodError } from "zod";

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return apiError("UNAUTHORIZED", "Faça login para registrar sua leitura.", 401);
  }

  try {
    const body = await request.json();
    const parsed = createReadingSchema.parse(body);

    // 1. Insert immutable personal reading_log
    const { data: readingLog, error: logError } = await supabase
      .from("reading_logs")
      .insert({
        user_id: user.id,
        chapters_json: parsed.chapters,
        chapters_count: parsed.chapters.length,
        translation_code: parsed.translationCode.toUpperCase(),
        source: parsed.source,
      })
      .select("id")
      .single();

    if (logError || !readingLog) {
      return apiError(
        "READING_LOG_FAILED",
        logError?.message ?? "Não foi possível salvar seu registro de leitura.",
        400
      );
    }

    const publishedCheckins: {
      checkinId: string;
      challengeId: string;
      checkinDate: string;
      matchedChaptersCount: number;
    }[] = [];

    const skippedChallenges: {
      challengeId: string;
      reason: string;
    }[] = [];

    if (parsed.targetChallenges.length > 0) {
      const targetIds = parsed.targetChallenges.map((t) => t.challengeId);

      // Load only challenges the user is a member of (enforced by RLS)
      const { data: challenges } = await supabase
        .from("challenges")
        .select("*")
        .in("id", targetIds);

      const challengeMap = new Map((challenges ?? []).map((c) => [c.id, c]));
      const serverNow = new Date();

      for (const target of parsed.targetChallenges) {
        const challenge = challengeMap.get(target.challengeId);
        if (!challenge) {
          skippedChallenges.push({
            challengeId: target.challengeId,
            reason: "NOT_A_MEMBER_OR_NOT_FOUND",
          });
          continue;
        }

        const todayInTz = getCivilDateInTimezone(serverNow, challenge.timezone);
        if (
          !isDateWithinRange(todayInTz, challenge.start_date, challenge.end_date)
        ) {
          skippedChallenges.push({
            challengeId: challenge.id,
            reason: "OUTSIDE_CHALLENGE_PERIOD",
          });
          continue;
        }

        const parsedScope = scopeConfigSchema.safeParse(challenge.scope_config);
        const scope = parsedScope.success
          ? parsedScope.data
          : ({ kind: "free_consistency" } as const);

        const matchedChapters = getMatchedChaptersForChallenge(
          parsed.chapters,
          scope
        );

        if (matchedChapters.length === 0) {
          skippedChallenges.push({
            challengeId: challenge.id,
            reason: "OUTSIDE_CHALLENGE_SCOPE",
          });
          continue;
        }

        const { data: inserted, error: checkinError } = await supabase
          .from("challenge_checkins")
          .insert({
            challenge_id: challenge.id,
            user_id: user.id,
            reading_log_id: readingLog.id,
            checkin_date: todayInTz,
            matched_chapters_json: matchedChapters,
            matched_chapters_count: matchedChapters.length,
            highlighted_verse_ref: target.highlightedVerseRef ?? null,
            highlighted_verse_text: target.highlightedVerseText ?? null,
            reflection: target.reflection ?? null,
            photo_path: target.photoPath ?? null,
          })
          .select("id, challenge_id, checkin_date, matched_chapters_count")
          .single();

        if (checkinError || !inserted) {
          skippedChallenges.push({
            challengeId: challenge.id,
            reason: checkinError?.message ?? "CHECKIN_INSERT_FAILED",
          });
          continue;
        }

        publishedCheckins.push({
          checkinId: inserted.id,
          challengeId: inserted.challenge_id,
          checkinDate: inserted.checkin_date,
          matchedChaptersCount: inserted.matched_chapters_count,
        });
      }
    }

    return NextResponse.json(
      {
        readingLogId: readingLog.id,
        publishedCheckins,
        skippedChallenges,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return handleZodError(error);
    }
    return apiError("INVALID_REQUEST", "Requisição inválida.", 400);
  }
}
