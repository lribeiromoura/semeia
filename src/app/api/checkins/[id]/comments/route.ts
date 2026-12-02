import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { apiError, handleZodError } from "@/lib/api/responses";
import { createCommentSchema } from "@/lib/domain/validators";
import { createSignedUrlsMap } from "@/lib/supabase/storage";
import { ZodError } from "zod";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return apiError("UNAUTHORIZED", "Faça login para ver os comentários.", 401);
  }

  const { id: checkinId } = await context.params;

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
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return apiError("UNAUTHORIZED", "Faça login para comentar.", 401);
  }

  const { id: checkinId } = await context.params;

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
        error?.message ?? "Não foi possível publicar o comentário.",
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
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return apiError("UNAUTHORIZED", "Faça login para excluir comentários.", 401);
  }

  const { id: checkinId } = await context.params;
  const { searchParams } = new URL(request.url);
  const commentId = searchParams.get("commentId");

  if (!commentId) {
    return apiError("MISSING_COMMENT_ID", "Informe o comentário a excluir.", 400);
  }

  const { error } = await supabase
    .from("checkin_comments")
    .delete()
    .eq("id", commentId)
    .eq("checkin_id", checkinId);

  if (error) {
    return apiError(
      "DELETE_FAILED",
      "Você não tem permissão para excluir este comentário.",
      403
    );
  }

  return NextResponse.json({ deleted: true });
}
