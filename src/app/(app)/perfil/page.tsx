import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createSignedUrlsMap } from "@/lib/supabase/storage";
import type { ProfileRow } from "@/lib/supabase/database.types";
import { ProfileFormClient } from "./ProfileFormClient";

export default async function PerfilPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (!profile) {
    redirect("/onboarding");
  }

  const avatarMap = await createSignedUrlsMap(supabase, "avatars", [
    profile.avatar_path,
  ]);

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Perfil</h1>
        <p className="text-sm text-muted-foreground">
          Gerencie seu nome, tradução da Bíblia e tema do aplicativo.
        </p>
      </header>

      <ProfileFormClient
        profile={profile as ProfileRow}
        email={user.email ?? ""}
        initialAvatarUrl={
          profile.avatar_path
            ? avatarMap.get(profile.avatar_path) ?? null
            : null
        }
      />
    </div>
  );
}
