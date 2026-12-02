import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { requirePlatformAdmin } from "@/lib/security/access";
import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, forbiddenError, handleZodError } from "@/lib/api/responses";
import {
  adminUpdateUserStatusSchema,
  isValidUuid,
} from "@/lib/domain/validators";
import type { AccountAccessRow } from "@/lib/supabase/database.types";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePlatformAdmin();
  if (!auth.ok) return auth.response;

  const { user: adminUser } = auth;
  const { id: targetUserId } = await context.params;

  if (!isValidUuid(targetUserId)) {
    return apiError("INVALID_ID", "Identificador de usuário inválido.", 400);
  }

  if (targetUserId === adminUser.id) {
    return forbiddenError(
      "Você não pode alterar o status da sua própria conta administrativa."
    );
  }

  try {
    const body = await request.json();
    const { approvalStatus } = adminUpdateUserStatusSchema.parse(body);

    const admin = createAdminClient();
    const { data: targetRow } = await admin
      .from("account_access")
      .select("*")
      .eq("user_id", targetUserId)
      .maybeSingle();

    if (!targetRow) {
      return apiError("NOT_FOUND", "Usuário não encontrado.", 404);
    }

    const target = targetRow as AccountAccessRow;
    if (target.is_platform_admin) {
      return forbiddenError(
        "Não é permitido alterar o status de outro administrador da plataforma."
      );
    }

    const { data: updated, error } = await admin
      .from("account_access")
      .update({
        approval_status: approvalStatus,
        reviewed_by: adminUser.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq("user_id", targetUserId)
      .select("user_id, approval_status, reviewed_at")
      .single();

    if (error || !updated) {
      return apiError(
        "ADMIN_UPDATE_FAILED",
        "Não foi possível atualizar o status deste usuário.",
        500
      );
    }

    revalidatePath("/admin/aprovacoes");

    return NextResponse.json({
      user: {
        userId: updated.user_id,
        approvalStatus: updated.approval_status,
        reviewedAt: updated.reviewed_at,
      },
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return handleZodError(error);
    }
    return apiError("INVALID_REQUEST", "Requisição inválida.", 400);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePlatformAdmin();
  if (!auth.ok) return auth.response;

  const { user: adminUser } = auth;
  const { id: targetUserId } = await context.params;

  if (!isValidUuid(targetUserId)) {
    return apiError("INVALID_ID", "Identificador de usuário inválido.", 400);
  }

  if (targetUserId === adminUser.id) {
    return forbiddenError(
      "Você não pode excluir sua própria conta administrativa."
    );
  }

  const admin = createAdminClient();
  const { data: targetRow } = await admin
    .from("account_access")
    .select("*")
    .eq("user_id", targetUserId)
    .maybeSingle();

  if (!targetRow) {
    return apiError("NOT_FOUND", "Usuário não encontrado.", 404);
  }

  const target = targetRow as AccountAccessRow;
  if (target.is_platform_admin) {
    return forbiddenError(
      "Não é permitido excluir contas de administradores da plataforma."
    );
  }

  if (target.approval_status !== "pending" && target.approval_status !== "rejected") {
    return apiError(
      "DELETE_NOT_ALLOWED",
      "A exclusão definitiva pelo painel é permitida apenas para cadastros pendentes ou recusados.",
      400
    );
  }

  // Permanently delete auth credential (cascades to profiles & account_access per LGPD retention)
  const { error } = await admin.auth.admin.deleteUser(targetUserId);
  if (error) {
    return apiError(
      "DELETE_USER_FAILED",
      "Não foi possível excluir definitivamente este cadastro.",
      500
    );
  }

  revalidatePath("/admin/aprovacoes");

  return NextResponse.json({ deleted: true });
}
