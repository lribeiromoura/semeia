import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { requireApprovedUser } from "@/lib/security/access";
import { consumeRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import { apiError, handleZodError, rateLimitError } from "@/lib/api/responses";
import { changePasswordSchema } from "@/lib/domain/validators";

export async function POST(request: Request) {
  const auth = await requireApprovedUser("Faça login para alterar sua senha.");
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;

  const rl = await consumeRateLimit(
    "auth_change_password",
    user.id,
    RATE_LIMITS.authChangePassword
  );
  if (!rl.allowed) {
    return rateLimitError(rl.retryAfterSeconds);
  }

  try {
    const body = await request.json();
    const { currentPassword, newPassword } = changePasswordSchema.parse(body);

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey || !user.email) {
      return apiError(
        "SERVER_MISCONFIGURED",
        "Não foi possível validar sua senha atual no momento.",
        500
      );
    }

    // Verify current password using an isolated non-persisted auth client
    const verifier = createSupabaseJsClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { error: verifyError } = await verifier.auth.signInWithPassword({
      email: user.email,
      password: currentPassword,
    });

    if (verifyError) {
      return apiError(
        "INVALID_CURRENT_PASSWORD",
        "A senha atual informada está incorreta.",
        400
      );
    }

    const { error: updateError } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (updateError) {
      return apiError(
        "PASSWORD_UPDATE_FAILED",
        "Não foi possível atualizar sua senha. Tente novamente.",
        400
      );
    }

    return NextResponse.json({ updated: true });
  } catch (error) {
    if (error instanceof ZodError) {
      return handleZodError(error);
    }
    return apiError("INVALID_REQUEST", "Requisição inválida.", 400);
  }
}
