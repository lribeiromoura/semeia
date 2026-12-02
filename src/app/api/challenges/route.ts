import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { requireApprovedUser } from "@/lib/security/access";
import { consumeRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import { apiError, handleZodError, rateLimitError } from "@/lib/api/responses";
import { createChallengeSchema } from "@/lib/domain/validators";
import {
  getChallengeStatus,
  getCivilDateInTimezone,
} from "@/lib/domain/timezone";

export async function GET() {
  const auth = await requireApprovedUser("Faça login para ver seus desafios.");
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;

  const { data: memberships, error: memError } = await supabase
    .from("challenge_members")
    .select("challenge_id, role, joined_at")
    .eq("user_id", user.id);

  if (memError) {
    return apiError("DB_ERROR", "Erro ao carregar seus desafios.", 500);
  }

  const ids = (memberships ?? []).map((m) => m.challenge_id);
  if (ids.length === 0) {
    return NextResponse.json({ challenges: [] });
  }

  const { data: challenges, error } = await supabase
    .from("challenges")
    .select("*")
    .in("id", ids)
    .order("created_at", { ascending: false });

  if (error) {
    return apiError("DB_ERROR", "Erro ao listar desafios.", 500);
  }

  const roleMap = new Map(
    (memberships ?? []).map((m) => [m.challenge_id, m.role])
  );

  const enriched = (challenges ?? []).map((c) => {
    const todayInTz = getCivilDateInTimezone(new Date(), c.timezone);
    return {
      ...c,
      role: roleMap.get(c.id) ?? "member",
      status: getChallengeStatus(c.start_date, c.end_date, todayInTz),
      todayInTz,
    };
  });

  return NextResponse.json({ challenges: enriched });
}

export async function POST(request: Request) {
  const auth = await requireApprovedUser("Faça login para criar um desafio.");
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;

  const rl = await consumeRateLimit(
    "challenges_create",
    user.id,
    RATE_LIMITS.challengesCreate
  );
  if (!rl.allowed) {
    return rateLimitError(rl.retryAfterSeconds);
  }

  try {
    const body = await request.json();
    const parsed = createChallengeSchema.parse(body);

    let readingPlanId = parsed.readingPlanId ?? null;
    if (
      parsed.challengeType === "reading_plan" &&
      !readingPlanId &&
      parsed.scopeConfig.kind === "reading_plan"
    ) {
      const { data: plan } = await supabase
        .from("reading_plan_templates")
        .select("id")
        .eq("slug", parsed.scopeConfig.planSlug)
        .maybeSingle();
      readingPlanId = plan?.id ?? null;
    }

    const challengeId = crypto.randomUUID();

    // Insert without RETURNING so AFTER INSERT trigger (trg_challenge_add_creator_admin)
    // runs before SELECT RLS (is_challenge_member) is evaluated.
    const { error: insertError } = await supabase.from("challenges").insert({
      id: challengeId,
      created_by: user.id,
      title: parsed.title,
      description: parsed.description ?? null,
      challenge_type: parsed.challengeType,
      scope_config: parsed.scopeConfig,
      reading_plan_id: readingPlanId,
      scoring_mode: parsed.scoringMode,
      scoring_config: parsed.scoringConfig ?? {},
      daily_min_chapters: parsed.dailyMinChapters,
      collective_goal_chapters: parsed.collectiveGoalChapters ?? null,
      start_date: parsed.startDate,
      end_date: parsed.endDate,
      timezone: parsed.timezone,
    });

    if (insertError) {
      return apiError(
        "CREATE_CHALLENGE_FAILED",
        "Não foi possível criar o desafio. Verifique as regras informadas.",
        400
      );
    }

    const { data: created, error: fetchError } = await supabase
      .from("challenges")
      .select("*")
      .eq("id", challengeId)
      .single();

    if (fetchError || !created) {
      return apiError(
        "CREATE_CHALLENGE_FAILED",
        "Desafio criado, mas não foi possível carregá-lo.",
        400
      );
    }

    revalidatePath("/");
    revalidatePath("/desafios");
    revalidatePath(`/desafios/${challengeId}`);

    return NextResponse.json({ challenge: created }, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) {
      return handleZodError(error);
    }
    return apiError("INVALID_REQUEST", "Requisição inválida.", 400);
  }
}
