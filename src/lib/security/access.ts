import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminClientConfig } from "@/lib/supabase/admin";
import {
  apiError,
  forbiddenError,
  notApprovedError,
} from "@/lib/api/responses";
import type { AccountAccessRow } from "@/lib/supabase/database.types";

export function getConfiguredPlatformAdminEmails(): Set<string> {
  const raw = process.env.PLATFORM_ADMIN_EMAILS ?? "";
  return new Set(
    raw
      .split(/[\s,;]+/)
      .map((item) => item.trim().toLowerCase())
      .filter((item) => item.includes("@"))
  );
}

export function isConfiguredPlatformAdminEmail(
  email: string | null | undefined
): boolean {
  if (!email) return false;
  return getConfiguredPlatformAdminEmails().has(email.trim().toLowerCase());
}

/**
 * Ensures accounts whose email is listed in server-only PLATFORM_ADMIN_EMAILS
 * are synchronized as approved platform admins in account_access.
 * Never grants admin to any email not present in PLATFORM_ADMIN_EMAILS.
 */
export async function syncPlatformAdminFromEnv(
  user: Pick<User, "id" | "email">
): Promise<AccountAccessRow | null> {
  if (!hasAdminClientConfig() || !user.email) {
    return null;
  }

  const normalizedEmail = user.email.trim().toLowerCase();
  const shouldBeAdmin = isConfiguredPlatformAdminEmail(normalizedEmail);
  const admin = createAdminClient();

  const { data: existing } = await admin
    .from("account_access")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!existing) {
    const { data: preapproved } = await admin
      .from("preapproved_emails")
      .select("id")
      .eq("email", normalizedEmail)
      .maybeSingle();

    const approvalStatus =
      shouldBeAdmin || preapproved ? "approved" : "pending";

    const { data: inserted } = await admin
      .from("account_access")
      .upsert(
        {
          user_id: user.id,
          email: normalizedEmail,
          approval_status: approvalStatus,
          is_platform_admin: shouldBeAdmin,
          reviewed_at: approvalStatus === "approved" ? new Date().toISOString() : null,
        },
        { onConflict: "user_id" }
      )
      .select("*")
      .maybeSingle();

    return (inserted as AccountAccessRow | null) ?? null;
  }

  const row = existing as AccountAccessRow;
  if (
    shouldBeAdmin &&
    (!row.is_platform_admin || row.approval_status !== "approved")
  ) {
    const { data: updated } = await admin
      .from("account_access")
      .update({
        is_platform_admin: true,
        approval_status: "approved",
        reviewed_at: new Date().toISOString(),
      })
      .eq("user_id", user.id)
      .select("*")
      .maybeSingle();

    return (updated as AccountAccessRow | null) ?? row;
  }

  return row;
}

/**
 * Loads the current user's account_access record via RLS first,
 * falling back to service-role synchronization only if the record is missing
 * or an env-configured platform admin still needs promotion/approval sync.
 */
export async function getAccountAccess(
  supabase: SupabaseClient,
  user: Pick<User, "id" | "email">
): Promise<AccountAccessRow | null> {
  const { data } = await supabase
    .from("account_access")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  const row = (data as AccountAccessRow | null) ?? null;
  const shouldBeAdmin = isConfiguredPlatformAdminEmail(user.email);

  if (
    row &&
    (!shouldBeAdmin ||
      (row.is_platform_admin && row.approval_status === "approved"))
  ) {
    return row;
  }

  if (hasAdminClientConfig()) {
    const synced = await syncPlatformAdminFromEnv(user);
    if (synced) return synced;
  }

  return row;
}

export type ApprovedGuardResult =
  | {
      ok: true;
      supabase: SupabaseClient;
      user: User;
      access: AccountAccessRow;
    }
  | {
      ok: false;
      response: NextResponse;
    };

export async function requireApprovedUser(
  unauthenticatedMessage = "Faça login para continuar."
): Promise<ApprovedGuardResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      response: apiError("UNAUTHORIZED", unauthenticatedMessage, 401),
    };
  }

  const access = await getAccountAccess(supabase, user);
  if (!access || access.approval_status !== "approved") {
    return {
      ok: false,
      response: notApprovedError(),
    };
  }

  return { ok: true, supabase, user, access };
}

export async function requirePlatformAdmin(): Promise<ApprovedGuardResult> {
  const base = await requireApprovedUser("Faça login para acessar a administração.");
  if (!base.ok) return base;

  if (!base.access.is_platform_admin) {
    return {
      ok: false,
      response: forbiddenError(
        "Acesso restrito ao administrador da plataforma."
      ),
    };
  }

  return base;
}
