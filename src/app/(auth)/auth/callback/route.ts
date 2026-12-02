import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAccountAccess } from "@/lib/security/access";
import { sanitizeNextPath } from "@/lib/domain/validators";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = sanitizeNextPath(searchParams.get("next"));

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=missing_code`);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const access = await getAccountAccess(supabase, user);
    if (!access || access.approval_status !== "approved") {
      return NextResponse.redirect(new URL("/aguardando-aprovacao", origin));
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("onboarding_completed")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile?.onboarding_completed) {
      const onboardingUrl = new URL("/onboarding", origin);
      if (next && next !== "/") {
        onboardingUrl.searchParams.set("next", next);
      }
      return NextResponse.redirect(onboardingUrl);
    }
  }

  return NextResponse.redirect(`${origin}${next}`);
}
