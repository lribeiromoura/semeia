import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/security/access";
import { createAdminClient } from "@/lib/supabase/admin";
import { apiError } from "@/lib/api/responses";
import { isValidUuid } from "@/lib/domain/validators";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePlatformAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return apiError("INVALID_ID", "Identificador inválido.", 400);
  }

  const admin = createAdminClient();
  const { data: deleted, error } = await admin
    .from("preapproved_emails")
    .delete()
    .eq("id", id)
    .select("id");

  if (error || !deleted || deleted.length === 0) {
    return apiError(
      "NOT_FOUND",
      "E-mail pré-autorizado não encontrado.",
      404
    );
  }

  revalidatePath("/admin/aprovacoes");

  return NextResponse.json({ deleted: true });
}
