import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { requireApprovedUser } from "@/lib/security/access";
import { consumeRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, handleZodError, rateLimitError } from "@/lib/api/responses";
import {
  createReadingSchema,
  isOwnedCheckinPhotoPath,
  scopeConfigSchema,
} from "@/lib/domain/validators";
import { getMatchedChaptersForChallenge } from "@/lib/domain/scope-matcher";
import {
  getCivilDateInTimezone,
  isDateWithinRange,
} from "@/lib/domain/timezone";
import {
  isAllowedTranslationCode,
  normalizeTranslationCode,
} from "@/lib/bible/types";

async function cleanupOrphanedPhoto(photoPath: string | null | undefined) {
  if (!photoPath) return;
  try {
    const admin = createAdminClient();
    await admin.storage.from("checkin-photos").remove([photoPath]);
  } catch {
    // Best-effort cleanup
  }
}

export async function POST(request: Request) {
  const auth = await requireApprovedUser("Faça login para registrar sua leitura.");
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;

  const rl = await consumeRateLimit(
    "readings_create",
    user.id,
    RATE_LIMITS.readingsCreate
  );
  if (!rl.allowed) {
    return rateLimitError(rl.retryAfterSeconds);
  }

  try {
    const body = await request.json();
    const parsed = createReadingSchema.parse(body);

    const normalizedTranslation = normalizeTranslationCode(
      parsed.translationCode
    );
    const translationCode = isAllowedTranslationCode(normalizedTranslation)
      ? normalizedTranslation
      : "NVT";

    // Pre-validate photoPath ownership across all target challenges before writing anything
    for (const target of parsed.targetChallenges) {
      if (
        target.photoPath &&
        !isOwnedCheckinPhotoPath(target.photoPath, target.challengeId, user.id)
      ) {
        return apiError(
          "INVALID_PHOTO_PATH",
          "O caminho da foto anexada não pertence à sua conta neste desafio.",
          400
        );
      }
    }

    // 1. Insert immutable personal reading_log (user-scoped RLS)
    const { data: readingLog, error: logError } = await supabase
      .from("reading_logs")
      .insert({
        user_id: user.id,
        chapters_json: parsed.chapters,
        chapters_count: parsed.chapters.length,
        translation_code: translationCode,
        source: parsed.source,
      })
      .select("id")
      .single();

    if (logError || !readingLog) {
      return apiError(
        "READING_LOG_FAILED",
        "Não foi possível salvar seu registro de leitura.",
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
      // Deduplicate target challenges by challengeId
      const seenTargets = new Set<string>();
      const uniqueTargets = parsed.targetChallenges.filter((t) => {
        if (seenTargets.has(t.challengeId)) return false;
        seenTargets.add(t.challengeId);
        return true;
      });

      const targetIds = uniqueTargets.map((t) => t.challengeId);

      // Load only challenges the user is an approved member of (enforced by RLS)
      const { data: challenges } = await supabase
        .from("challenges")
        .select("*")
        .in("id", targetIds);

      const challengeMap = new Map((challenges ?? []).map((c) => [c.id, c]));
      const serverNow = new Date();
      const admin = createAdminClient();

      for (const target of uniqueTargets) {
        const challenge = challengeMap.get(target.challengeId);
        if (!challenge) {
          await cleanupOrphanedPhoto(target.photoPath);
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
          await cleanupOrphanedPhoto(target.photoPath);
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
          await cleanupOrphanedPhoto(target.photoPath);
          skippedChallenges.push({
            challengeId: challenge.id,
            reason: "OUTSIDE_CHALLENGE_SCOPE",
          });
          continue;
        }

        // Insert check-in strictly through server-validated service_role client
        // (direct client INSERT on challenge_checkins is blocked by RLS)
        const { data: inserted, error: checkinError } = await admin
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
          await cleanupOrphanedPhoto(target.photoPath);
          skippedChallenges.push({
            challengeId: challenge.id,
            reason: "CHECKIN_INSERT_FAILED",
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

    revalidatePath("/");
    revalidatePath("/desafios");
    revalidatePath("/biblia");
    for (const published of publishedCheckins) {
      revalidatePath(`/desafios/${published.challengeId}`);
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
