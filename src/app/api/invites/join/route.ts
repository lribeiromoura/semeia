import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { requireApprovedUser } from "@/lib/security/access";
import { consumeRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import { apiError, handleZodError, rateLimitError } from "@/lib/api/responses";
import { inviteJoinSchema } from "@/lib/domain/validators";

export async function POST(request: Request) {
  const auth = await requireApprovedUser(
    "Faça login para aceitar este convite."
  );
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;

  const rl = await consumeRateLimit(
    "invite_join",
    user.id,
    RATE_LIMITS.inviteJoin
  );
  if (!rl.allowed) {
    return rateLimitError(rl.retryAfterSeconds);
  }

  try {
    const body = await request.json();
    const { code } = inviteJoinSchema.parse(body);

    const { data: challengeId, error } = await supabase.rpc(
      "join_challenge_by_invite",
      { p_invite_code: code }
    );

    if (error || !challengeId) {
      return apiError(
        "INVALID_INVITE",
        "Código de convite inválido ou expirado.",
        404
      );
    }

    revalidatePath("/");
    revalidatePath("/desafios");
    revalidatePath(`/desafios/${challengeId}`);

    return NextResponse.json({ challengeId });
  } catch (error) {
    if (error instanceof ZodError) {
      return handleZodError(error);
    }
    return apiError("INVALID_REQUEST", "Requisição inválida.", 400);
  }
}
