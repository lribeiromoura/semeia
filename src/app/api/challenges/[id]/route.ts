import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { requireApprovedUser } from "@/lib/security/access";
import { apiError, handleZodError } from "@/lib/api/responses";
import { isValidUuid, updateChallengeSchema } from "@/lib/domain/validators";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApprovedUser("Faça login para editar o desafio.");
  if (!auth.ok) return auth.response;

  const { supabase } = auth;
  const { id } = await context.params;

  if (!isValidUuid(id)) {
    return apiError("INVALID_ID", "Identificador de desafio inválido.", 400);
  }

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
      .maybeSingle();

    if (error || !data) {
      return apiError(
        "UPDATE_FAILED",
        "Apenas administradores podem editar este desafio.",
        403
      );
    }

    revalidatePath("/");
    revalidatePath("/desafios");
    revalidatePath(`/desafios/${id}`);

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
  const auth = await requireApprovedUser("Faça login para continuar.");
  if (!auth.ok) return auth.response;

  const { supabase } = auth;
  const { id } = await context.params;

  if (!isValidUuid(id)) {
    return apiError("INVALID_ID", "Identificador de desafio inválido.", 400);
  }

  const { searchParams } = new URL(request.url);
  const memberUserId = searchParams.get("memberUserId");

  if (memberUserId) {
    if (!isValidUuid(memberUserId)) {
      return apiError("INVALID_ID", "Identificador de participante inválido.", 400);
    }

    const { data: deletedRows, error } = await supabase
      .from("challenge_members")
      .delete()
      .eq("challenge_id", id)
      .eq("user_id", memberUserId)
      .select("user_id");

    if (error) {
      if (error.message?.includes("administrador ativo")) {
        return apiError(
          "LAST_ADMIN_CANNOT_LEAVE",
          "Você é o único administrador deste desafio. Promova outro membro ou exclua o desafio.",
          409
        );
      }
      return apiError(
        "REMOVE_MEMBER_FAILED",
        "Não foi possível remover o participante.",
        403
      );
    }

    if (!deletedRows || deletedRows.length === 0) {
      return apiError(
        "FORBIDDEN",
        "Você não tem permissão para remover este participante ou ele não foi encontrado.",
        403
      );
    }

    revalidatePath("/");
    revalidatePath("/desafios");
    revalidatePath(`/desafios/${id}`);

    return NextResponse.json({ removed: true });
  }

  const { data: deletedChallenge, error } = await supabase
    .from("challenges")
    .delete()
    .eq("id", id)
    .select("id");

  if (error || !deletedChallenge || deletedChallenge.length === 0) {
    return apiError(
      "DELETE_CHALLENGE_FAILED",
      "Apenas administradores podem excluir este desafio.",
      403
    );
  }

  revalidatePath("/");
  revalidatePath("/desafios");
  revalidatePath(`/desafios/${id}`);

  return NextResponse.json({ deleted: true });
}
