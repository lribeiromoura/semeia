import { redirect } from "next/navigation";
import {
  getRequestAuth,
  getRequestProfile,
  getRequestSupabase,
} from "@/lib/server/request-context";
import { createSignedUrlsMap } from "@/lib/supabase/storage";
import type { ProfileRow } from "@/lib/supabase/database.types";
import { ProfileFormClient } from "./ProfileFormClient";

export default async function PerfilPage() {
  const [auth, profile] = await Promise.all([
    getRequestAuth(),
    getRequestProfile(),
  ]);

  if (!auth) {
    redirect("/login");
  }

  if (!profile) {
    redirect("/onboarding");
  }

  let initialAvatarUrl: string | null = null;
  if (profile.avatar_path) {
    const supabase = await getRequestSupabase();
    const avatarMap = await createSignedUrlsMap(supabase, "avatars", [
      profile.avatar_path,
    ]);
    initialAvatarUrl = avatarMap.get(profile.avatar_path) ?? null;
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Perfil</h1>
        <p className="text-sm text-muted-foreground">
          Gerencie seu nome, tradução da Bíblia, segurança da conta e
          privacidade.
        </p>
      </header>

      <ProfileFormClient
        profile={profile as ProfileRow}
        email={auth.email}
        initialAvatarUrl={initialAvatarUrl}
        isPlatformAdmin={auth.isPlatformAdmin}
      />
    </div>
  );
}
