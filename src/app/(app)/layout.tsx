import { redirect } from "next/navigation";
import {
  getRequestAuth,
  getRequestProfile,
  getRequestSupabase,
} from "@/lib/server/request-context";
import { createSignedUrlsMap } from "@/lib/supabase/storage";
import { normalizeTranslationCode } from "@/lib/bible/types";
import { AppShell } from "@/components/layout/AppShell";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [auth, profile] = await Promise.all([
    getRequestAuth(),
    getRequestProfile(),
  ]);

  if (!auth) {
    redirect("/login");
  }

  if (auth.approvalStatus !== "approved") {
    redirect("/aguardando-aprovacao");
  }

  if (!profile?.onboarding_completed) {
    redirect("/onboarding");
  }

  let avatarUrl: string | null = null;
  if (profile.avatar_path) {
    const supabase = await getRequestSupabase();
    const avatarMap = await createSignedUrlsMap(supabase, "avatars", [
      profile.avatar_path,
    ]);
    avatarUrl = avatarMap.get(profile.avatar_path) ?? null;
  }

  return (
    <AppShell
      displayName={profile.display_name || "Participante"}
      avatarUrl={avatarUrl}
      preferredTranslation={normalizeTranslationCode(
        profile.preferred_translation
      )}
      isPlatformAdmin={auth.isPlatformAdmin}
    >
      {children}
    </AppShell>
  );
}
