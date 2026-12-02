import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { apiError, handleZodError } from "@/lib/api/responses";
import { reactionToggleSchema } from "@/lib/domain/validators";
import type { ReactionType } from "@/lib/supabase/database.types";
import { ZodError } from "zod";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return apiError("UNAUTHORIZED", "Faça login para reagir.", 401);
  }

  const { id: checkinId } = await context.params;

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
        return apiError("REACTION_ERROR", "Não foi possível registrar reação.", 400);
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
