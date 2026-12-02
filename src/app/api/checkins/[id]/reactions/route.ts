import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { requireApprovedUser } from "@/lib/security/access";
import { consumeRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import { apiError, handleZodError, rateLimitError } from "@/lib/api/responses";
import { isValidUuid, reactionToggleSchema } from "@/lib/domain/validators";
import type { ReactionType } from "@/lib/supabase/database.types";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApprovedUser("Faça login para reagir.");
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;
  const { id: checkinId } = await context.params;

  if (!isValidUuid(checkinId)) {
    return apiError("INVALID_ID", "Identificador de check-in inválido.", 400);
  }

  const rl = await consumeRateLimit(
    "social_write",
    user.id,
    RATE_LIMITS.socialWrite
  );
  if (!rl.allowed) {
    return rateLimitError(rl.retryAfterSeconds);
  }

  try {
    const body = await request.json();
    const { reactionType } = reactionToggleSchema.parse(body);

    const { data: checkin } = await supabase
      .from("challenge_checkins")
      .select("id, challenge_id")
      .eq("id", checkinId)
      .maybeSingle();

    if (!checkin) {
      return apiError(
        "NOT_FOUND",
        "Check-in não encontrado ou sem permissão.",
        404
      );
    }

    const { data: existing } = await supabase
      .from("checkin_reactions")
      .select("id")
      .eq("checkin_id", checkinId)
      .eq("user_id", user.id)
      .eq("reaction_type", reactionType)
      .maybeSingle();

    let active = false;

    if (existing) {
      await supabase.from("checkin_reactions").delete().eq("id", existing.id);
      active = false;
    } else {
      const { error } = await supabase.from("checkin_reactions").insert({
        checkin_id: checkinId,
        challenge_id: checkin.challenge_id,
        user_id: user.id,
        reaction_type: reactionType,
      });

      if (error) {
        return apiError(
          "REACTION_ERROR",
          "Não foi possível registrar reação.",
          400
        );
      }
      active = true;
    }

    const { data: allReactions } = await supabase
      .from("checkin_reactions")
      .select("reaction_type")
      .eq("checkin_id", checkinId);

    const counts: Record<ReactionType, number> = {
      amen: 0,
      fire: 0,
      heart: 0,
      insight: 0,
    };

    for (const r of allReactions ?? []) {
      const key = r.reaction_type as ReactionType;
      counts[key] = (counts[key] ?? 0) + 1;
    }

    return NextResponse.json({ active, counts });
  } catch (error) {
    if (error instanceof ZodError) {
      return handleZodError(error);
    }
    return apiError("INVALID_REQUEST", "Requisição inválida.", 400);
  }
}
