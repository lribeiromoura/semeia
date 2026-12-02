import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  getAccountAccess,
  isConfiguredPlatformAdminEmail,
} from "@/lib/security/access";
import {
  consumeRateLimit,
  getClientIpHash,
  RATE_LIMITS,
} from "@/lib/security/rate-limit";
import { CURRENT_PRIVACY_POLICY_VERSION } from "@/lib/security/privacy";
import { apiError, handleZodError, rateLimitError } from "@/lib/api/responses";
import { signupSchema } from "@/lib/domain/validators";

export async function POST(request: Request) {
  const ipHash = getClientIpHash(request);
  const rl = await consumeRateLimit("auth_signup", ipHash, RATE_LIMITS.authSignup);
  if (!rl.allowed) {
    return rateLimitError(rl.retryAfterSeconds);
  }

  try {
    const body = await request.json();
    const parsed = signupSchema.parse(body);

    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email: parsed.email,
      password: parsed.password,
      options: {
        data: {
          display_name: parsed.displayName,
          privacy_policy_version: CURRENT_PRIVACY_POLICY_VERSION,
          pending_invite_code: parsed.inviteCode ?? null,
        },
      },
    });

    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes("rate limit")) {
        return rateLimitError(60);
      }
      // Anti-enumeration: never confirm explicitly whether an email is already registered
      return apiError(
        "SIGNUP_FAILED",
        "Não foi possível concluir o cadastro com os dados informados. Se você já possui conta, utilize a aba Entrar.",
        400
      );
    }

    // Supabase may return a user with empty identities array when email already exists (anti-enumeration mode)
    if (
      data.user &&
      Array.isArray(data.user.identities) &&
      data.user.identities.length === 0
    ) {
      return apiError(
        "SIGNUP_FAILED",
        "Não foi possível concluir o cadastro com os dados informados. Se você já possui conta, utilize a aba Entrar.",
        400
      );
    }

    let approvalStatus: "approved" | "pending" = "pending";
    let autoJoinedChallengeId: string | null = null;
    if (data.user) {
      const access = await getAccountAccess(supabase, data.user);
      if (
        access?.approval_status === "approved" ||
        isConfiguredPlatformAdminEmail(parsed.email)
      ) {
        approvalStatus = "approved";
        autoJoinedChallengeId = access?.auto_joined_challenge_id ?? null;
      }
    }

    return NextResponse.json(
      {
        approvalStatus,
        autoJoinedChallengeId,
        hasSession: Boolean(data.session),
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
