import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { apiError, handleZodError } from "@/lib/api/responses";
import { updateChallengeSchema } from "@/lib/domain/validators";
import { ZodError } from "zod";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return apiError("UNAUTHORIZED", "Faça login para editar o desafio.", 401);
  }

  const { id } = await context.params;

  try {
    const body = await request.json();
    const parsed = updateChallengeSchema.parse(body);

    const { data, error } = await supabase
      .from("challenges")
      .update({
        title: parsed.title,
        description: parsed.description ?? null,
      })
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) {
      return apiError(
        "UPDATE_FAILED",
        "Apenas administradores podem editar este desafio.",
        403
      );
    }

    return NextResponse.json({ challenge: data });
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
    return apiError("UNAUTHORIZED", "Faça login para continuar.", 401);
  }

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const memberUserId = searchParams.get("memberUserId");

  if (memberUserId) {
    const { error } = await supabase
      .from("challenge_members")
      .delete()
      .eq("challenge_id", id)
      .eq("user_id", memberUserId);

    if (error) {
      return apiError(
        "REMOVE_MEMBER_FAILED",
        "Não foi possível remover o participante.",
        403
      );
    }
    return NextResponse.json({ removed: true });
  }

  const { error } = await supabase.from("challenges").delete().eq("id", id);
  if (error) {
    return apiError(
      "DELETE_CHALLENGE_FAILED",
      "Apenas administradores podem excluir este desafio.",
      403
    );
  }
  return NextResponse.json({ deleted: true });
}
