import { NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/security/access";
import { createAdminClient } from "@/lib/supabase/admin";
import { STALE_PENDING_DAYS } from "@/lib/security/privacy";
import { apiError } from "@/lib/api/responses";
import type { AccountAccessRow } from "@/lib/supabase/database.types";

export async function GET() {
  const auth = await requirePlatformAdmin();
  if (!auth.ok) return auth.response;

  const admin = createAdminClient();
  const [{ data: accessRows, error: accessErr }, { data: profileRows }] =
    await Promise.all([
      admin
        .from("account_access")
        .select("*")
        .order("created_at", { ascending: true }),
      admin.from("profiles").select("id, display_name"),
    ]);

  if (accessErr) {
    return apiError(
      "ADMIN_LOAD_FAILED",
      "Não foi possível carregar a lista de usuários.",
      500
    );
  }

  const nameMap = new Map(
    (profileRows ?? []).map((p) => [p.id as string, (p.display_name as string) || ""])
  );
  const staleCutoffMs = Date.now() - STALE_PENDING_DAYS * 24 * 60 * 60 * 1000;

  const users = ((accessRows ?? []) as AccountAccessRow[]).map((row) => ({
    userId: row.user_id,
    displayName: nameMap.get(row.user_id) || "Sem nome informado",
    email: row.email,
    approvalStatus: row.approval_status,
    isPlatformAdmin: row.is_platform_admin,
    privacyPolicyVersion: row.privacy_policy_version,
    privacyAcceptedAt: row.privacy_accepted_at,
    hasPendingInvite: Boolean(row.pending_invite_code),
    reviewedAt: row.reviewed_at,
    createdAt: row.created_at,
    stalePending:
      row.approval_status === "pending" &&
      new Date(row.created_at).getTime() < staleCutoffMs,
  }));

  return NextResponse.json({ users });
}
