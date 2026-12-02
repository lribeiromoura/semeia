import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { requirePlatformAdmin } from "@/lib/security/access";
import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, handleZodError } from "@/lib/api/responses";
import { adminPreapprovedEmailsSchema } from "@/lib/domain/validators";

export async function GET() {
  const auth = await requirePlatformAdmin();
  if (!auth.ok) return auth.response;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("preapproved_emails")
    .select("id, email, note, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    return apiError(
      "ALLOWLIST_LOAD_FAILED",
      "Não foi possível carregar os e-mails pré-autorizados.",
      500
    );
  }

  return NextResponse.json({ emails: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requirePlatformAdmin();
  if (!auth.ok) return auth.response;

  const { user: adminUser } = auth;

  try {
    const body = await request.json();
    const parsed = adminPreapprovedEmailsSchema.parse(body);

    const uniqueEmails = [...new Set(parsed.emails.map((e) => e.trim().toLowerCase()))];
    const admin = createAdminClient();

    // Count pending accounts matching these emails before insert so we can report autoApprovedCount
    const { data: matchingPending } = await admin
      .from("account_access")
      .select("user_id")
      .in("email", uniqueEmails)
      .eq("approval_status", "pending");

    const rows = uniqueEmails.map((email) => ({
      email,
      note: parsed.note ?? null,
      added_by: adminUser.id,
    }));

    const { data: inserted, error } = await admin
      .from("preapproved_emails")
      .upsert(rows, { onConflict: "email", ignoreDuplicates: true })
      .select("id, email, note, created_at");

    if (error) {
      return apiError(
        "ALLOWLIST_ADD_FAILED",
        "Não foi possível salvar os e-mails pré-autorizados.",
        500
      );
    }

    // Ensure any pending accounts with these emails are approved even if email already existed in allowlist
    if ((matchingPending ?? []).length > 0) {
      await admin
        .from("account_access")
        .update({
          approval_status: "approved",
          reviewed_by: adminUser.id,
          reviewed_at: new Date().toISOString(),
        })
        .in("email", uniqueEmails)
        .eq("approval_status", "pending");
    }

    revalidatePath("/admin/aprovacoes");

    return NextResponse.json(
      {
        added: inserted ?? [],
        autoApprovedCount: (matchingPending ?? []).length,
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
