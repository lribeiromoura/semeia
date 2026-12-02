import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAccountAccess } from "@/lib/security/access";
import { createSignedUrlsMap } from "@/lib/supabase/storage";
import { normalizeTranslationCode } from "@/lib/bible/types";
import { AppShell } from "@/components/layout/AppShell";

export const dynamic = "force-dynamic";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const access = await getAccountAccess(supabase, user);
  if (!access || access.approval_status !== "approved") {
    redirect("/aguardando-aprovacao");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "display_name, avatar_path, preferred_translation, onboarding_completed"
    )
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.onboarding_completed) {
    redirect("/onboarding");
  }

  const avatarMap = await createSignedUrlsMap(supabase, "avatars", [
    profile.avatar_path,
  ]);

  return (
    <AppShell
      displayName={profile.display_name || "Participante"}
      avatarUrl={
        profile.avatar_path ? avatarMap.get(profile.avatar_path) ?? null : null
      }
      preferredTranslation={normalizeTranslationCode(
        profile.preferred_translation
      )}
      isPlatformAdmin={access.is_platform_admin}
    >
      {children}
    </AppShell>
  );
}
