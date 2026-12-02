import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { requireApprovedUser } from "@/lib/security/access";
import { consumeRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import { apiError, handleZodError, rateLimitError } from "@/lib/api/responses";
import { createCommentSchema, isValidUuid } from "@/lib/domain/validators";
import { createSignedUrlsMap } from "@/lib/supabase/storage";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApprovedUser("Faça login para ver os comentários.");
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;
  const { id: checkinId } = await context.params;

  if (!isValidUuid(checkinId)) {
    return apiError("INVALID_ID", "Identificador de check-in inválido.", 400);
  }

  const { data: checkin } = await supabase
    .from("challenge_checkins")
    .select("id, challenge_id")
    .eq("id", checkinId)
    .maybeSingle();

  if (!checkin) {
    return apiError("NOT_FOUND", "Check-in não encontrado.", 404);
  }

  const [{ data: comments }, { data: membership }] = await Promise.all([
    supabase
      .from("checkin_comments")
      .select("id, user_id, content, created_at, profiles(display_name, avatar_path)")
      .eq("checkin_id", checkinId)
      .order("created_at", { ascending: true }),
    supabase
      .from("challenge_members")
      .select("role")
      .eq("challenge_id", checkin.challenge_id)
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  const avatarMap = await createSignedUrlsMap(
    supabase,
    "avatars",
    (comments ?? []).map((c) => {
      const p = Array.isArray(c.profiles) ? c.profiles[0] : c.profiles;
      return p?.avatar_path ?? null;
    })
  );

  const isAdmin = membership?.role === "admin";

  return NextResponse.json({
    comments: (comments ?? []).map((c) => {
      const p = Array.isArray(c.profiles) ? c.profiles[0] : c.profiles;
      return {
        id: c.id,
        userId: c.user_id,
        authorName: p?.display_name || "Participante",
        authorAvatarUrl: p?.avatar_path ? avatarMap.get(p.avatar_path) ?? null : null,
        content: c.content,
        createdAt: c.created_at,
        canDelete: c.user_id === user.id || isAdmin,
      };
    }),
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApprovedUser("Faça login para comentar.");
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
    const { content } = createCommentSchema.parse(body);

    const { data: checkin } = await supabase
      .from("challenge_checkins")
      .select("id, challenge_id")
      .eq("id", checkinId)
      .maybeSingle();

    if (!checkin) {
      return apiError("NOT_FOUND", "Check-in não encontrado.", 404);
    }

    const { data: inserted, error } = await supabase
      .from("checkin_comments")
      .insert({
        checkin_id: checkinId,
        challenge_id: checkin.challenge_id,
        user_id: user.id,
        content,
      })
      .select("id, user_id, content, created_at, profiles(display_name, avatar_path)")
      .single();

    if (error || !inserted) {
      return apiError(
        "COMMENT_FAILED",
        "Não foi possível publicar o comentário.",
        400
      );
    }

    const p = Array.isArray(inserted.profiles)
      ? inserted.profiles[0]
      : inserted.profiles;
    const avatarMap = await createSignedUrlsMap(supabase, "avatars", [
      p?.avatar_path ?? null,
    ]);

    return NextResponse.json(
      {
        comment: {
          id: inserted.id,
          userId: inserted.user_id,
          authorName: p?.display_name || "Participante",
          authorAvatarUrl: p?.avatar_path
            ? avatarMap.get(p.avatar_path) ?? null
            : null,
          content: inserted.content,
          createdAt: inserted.created_at,
          canDelete: true,
        },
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

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApprovedUser("Faça login para excluir comentários.");
  if (!auth.ok) return auth.response;

  const { supabase } = auth;
  const { id: checkinId } = await context.params;

  if (!isValidUuid(checkinId)) {
    return apiError("INVALID_ID", "Identificador de check-in inválido.", 400);
  }

  const { searchParams } = new URL(request.url);
  const commentId = searchParams.get("commentId");

  if (!isValidUuid(commentId)) {
    return apiError(
      "INVALID_COMMENT_ID",
      "Informe um identificador válido de comentário.",
      400
    );
  }

  const { data: deletedRows, error } = await supabase
    .from("checkin_comments")
    .delete()
    .eq("id", commentId)
    .eq("checkin_id", checkinId)
    .select("id");

  if (error || !deletedRows || deletedRows.length === 0) {
    return apiError(
      "DELETE_FAILED",
      "Você não tem permissão para excluir este comentário ou ele não foi encontrado.",
      403
    );
  }

  return NextResponse.json({ deleted: true });
}
