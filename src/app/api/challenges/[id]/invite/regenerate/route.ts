import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireApprovedUser } from "@/lib/security/access";
import { consumeRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import { apiError, rateLimitError } from "@/lib/api/responses";
import { isValidUuid } from "@/lib/domain/validators";

function generateSecureInviteCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += alphabet[crypto.randomInt(0, alphabet.length)];
  }
  return code;
}

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApprovedUser(
    "Faça login para regenerar o convite."
  );
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;
  const { id } = await context.params;

  if (!isValidUuid(id)) {
    return apiError("INVALID_ID", "Identificador de desafio inválido.", 400);
  }

  const rl = await consumeRateLimit(
    "invite_regenerate",
    user.id,
    RATE_LIMITS.inviteRegenerate
  );
  if (!rl.allowed) {
    return rateLimitError(rl.retryAfterSeconds);
  }

  const { data: membership } = await supabase
    .from("challenge_members")
    .select("role")
    .eq("challenge_id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (membership?.role !== "admin") {
    return apiError(
      "FORBIDDEN",
      "Apenas administradores podem regenerar o código de convite.",
      403
    );
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const nextCode = generateSecureInviteCode();
    const { data, error } = await supabase
      .from("challenges")
      .update({ invite_code: nextCode })
      .eq("id", id)
      .select("id, invite_code")
      .maybeSingle();

    if (!error && data) {
      return NextResponse.json({
        challengeId: data.id,
        inviteCode: data.invite_code,
      });
    }
  }

  return apiError(
    "REGENERATE_FAILED",
    "Não foi possível gerar um novo código. Tente novamente.",
    500
  );
}
