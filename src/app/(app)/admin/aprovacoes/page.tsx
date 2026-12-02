import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import {
  getRequestSupabase,
  getRequestUser,
} from "@/lib/server/request-context";
import { getAccountAccess } from "@/lib/security/access";
import { createAdminClient } from "@/lib/supabase/admin";
import { STALE_PENDING_DAYS } from "@/lib/security/privacy";
import type { AccountAccessRow } from "@/lib/supabase/database.types";
import {
  AdminApprovalsClient,
  type AdminPreapprovedItem,
  type AdminUserItem,
} from "./AdminApprovalsClient";

export const dynamic = "force-dynamic";

export default async function AdminApprovalsPage() {
  const user = await getRequestUser();
  if (!user) {
    redirect("/login");
  }

  // Live DB authorization check is mandatory for the platform admin panel
  const supabase = await getRequestSupabase();
  const access = await getAccountAccess(supabase, {
    id: user.id,
    email: user.email,
  });
  if (!access?.is_platform_admin) {
    redirect("/");
  }

  const admin = createAdminClient();
  const [{ data: accessRows }, { data: profileRows }, { data: allowlistRows }] =
    await Promise.all([
      admin
        .from("account_access")
        .select("*")
        .order("created_at", { ascending: true }),
      admin.from("profiles").select("id, display_name"),
      admin
        .from("preapproved_emails")
        .select("id, email, note, created_at")
        .order("created_at", { ascending: false }),
    ]);

  const nameMap = new Map(
    (profileRows ?? []).map((p) => [
      p.id as string,
      (p.display_name as string) || "",
    ])
  );
  const staleCutoffMs = Date.now() - STALE_PENDING_DAYS * 24 * 60 * 60 * 1000;

  const users: AdminUserItem[] = ((accessRows ?? []) as AccountAccessRow[]).map(
    (row) => ({
      userId: row.user_id,
      displayName: nameMap.get(row.user_id) || "Sem nome informado",
      email: row.email,
      approvalStatus: row.approval_status,
      isPlatformAdmin: row.is_platform_admin,
      privacyPolicyVersion: row.privacy_policy_version,
      hasPendingInvite: Boolean(row.pending_invite_code),
      createdAt: row.created_at,
      stalePending:
        row.approval_status === "pending" &&
        new Date(row.created_at).getTime() < staleCutoffMs,
    })
  );

  const preapproved: AdminPreapprovedItem[] = (allowlistRows ?? []).map(
    (row) => ({
      id: row.id as string,
      email: row.email as string,
      note: (row.note as string | null) ?? null,
      createdAt: row.created_at as string,
    })
  );

  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <div className="inline-flex items-center gap-2 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
          <ShieldCheck className="size-3.5" />
          Administração da plataforma
        </div>
        <h1 className="text-2xl font-bold tracking-tight">
          Aprovação de cadastros
        </h1>
        <p className="text-sm text-muted-foreground">
          Aprove solicitações pendentes, gerencie e-mails pré-autorizados de
          amigos e controle o acesso ao Semeia.
        </p>
      </header>

      <AdminApprovalsClient
        currentAdminId={user.id}
        initialUsers={users}
        initialPreapproved={preapproved}
      />
    </div>
  );
}
