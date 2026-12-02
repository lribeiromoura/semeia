import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { requireApprovedUser } from "@/lib/security/access";
import { consumeRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import { apiError, handleZodError, rateLimitError } from "@/lib/api/responses";
import {
  isValidUuid,
  updateCheckinSameDaySchema,
} from "@/lib/domain/validators";
import { getCivilDateInTimezone } from "@/lib/domain/timezone";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApprovedUser("Faça login para editar seu check-in.");
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;
  const { id: checkinId } = await context.params;

  if (!isValidUuid(checkinId)) {
    return apiError("INVALID_ID", "Identificador de check-in inválido.", 400);
  }

  const rl = await consumeRateLimit(
    "checkin_update",
    user.id,
    RATE_LIMITS.checkinUpdate
  );
  if (!rl.allowed) {
    return rateLimitError(rl.retryAfterSeconds);
  }

  try {
    const body = await request.json();
    const parsed = updateCheckinSameDaySchema.parse(body);

    const { data: existing } = await supabase
      .from("challenge_checkins")
      .select("id, user_id, checkin_date, challenge_id, challenges(timezone)")
      .eq("id", checkinId)
      .maybeSingle();

    if (!existing || existing.user_id !== user.id) {
      return apiError(
        "NOT_FOUND",
        "Check-in não encontrado ou sem permissão para edição.",
        404
      );
    }

    const challengeMeta = Array.isArray(existing.challenges)
      ? existing.challenges[0]
      : existing.challenges;
    const timezone = challengeMeta?.timezone ?? "America/Sao_Paulo";
    const todayInTz = getCivilDateInTimezone(new Date(), timezone);

    if (todayInTz !== existing.checkin_date) {
      return apiError(
        "EDIT_WINDOW_EXPIRED",
        "Reflexão e versículo destacado só podem ser editados no mesmo dia do check-in.",
        403
      );
    }

    const updatePayload: Record<string, string | null> = {};
    if (parsed.reflection !== undefined) {
      updatePayload.reflection = parsed.reflection || null;
    }
    if (parsed.highlightedVerseRef !== undefined) {
      updatePayload.highlighted_verse_ref = parsed.highlightedVerseRef || null;
    }
    if (parsed.highlightedVerseText !== undefined) {
      updatePayload.highlighted_verse_text =
        parsed.highlightedVerseText || null;
    }

    const { data: updated, error } = await supabase
      .from("challenge_checkins")
      .update(updatePayload)
      .eq("id", checkinId)
      .eq("user_id", user.id)
      .select("id, reflection, highlighted_verse_ref, highlighted_verse_text")
      .maybeSingle();

    if (error || !updated) {
      return apiError(
        "EDIT_WINDOW_EXPIRED",
        "Não foi possível editar este check-in. A edição é permitida apenas no mesmo dia civil.",
        403
      );
    }

    revalidatePath(`/desafios/${existing.challenge_id}`);

    return NextResponse.json({
      checkin: {
        id: updated.id,
        reflection: updated.reflection,
        highlightedVerseRef: updated.highlighted_verse_ref,
        highlightedVerseText: updated.highlighted_verse_text,
      },
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return handleZodError(error);
    }
    return apiError("INVALID_REQUEST", "Requisição inválida.", 400);
  }
}
