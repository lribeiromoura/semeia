import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import type { ChallengeRow } from "@/lib/supabase/database.types";
import { Button } from "@/components/ui/button";
import { ChallengeSettingsClient } from "./ChallengeSettingsClient";

export default async function ChallengeSettingsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const [{ data: challenge }, { data: memberRows }] = await Promise.all([
    supabase.from("challenges").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("challenge_members")
      .select("user_id, role, profiles(display_name)")
      .eq("challenge_id", id)
      .order("joined_at", { ascending: true }),
  ]);

  if (!challenge) notFound();

  const members = (memberRows ?? []).map((row) => {
    const p = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    return {
      userId: row.user_id,
      displayName: p?.display_name || "Participante",
      role: row.role as "admin" | "member",
    };
  });

  const me = members.find((m) => m.userId === user.id);

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2"
          render={<Link href={`/desafios/${id}`} />}
        >
          <ArrowLeft className="size-4" />
          Voltar para o desafio
        </Button>
        <h1 className="text-2xl font-bold tracking-tight">Configurações</h1>
      </header>

      <ChallengeSettingsClient
        challenge={challenge as ChallengeRow}
        currentUserId={user.id}
        isAdmin={me?.role === "admin"}
        members={members}
      />
    </div>
  );
}
