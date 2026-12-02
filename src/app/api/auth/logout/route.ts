import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  ACCESS_CONTEXT_COOKIE_NAME,
  getExpiredAccessContextCookieOptions,
} from "@/lib/security/access-cookie";

export async function POST() {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch {
    // Idempotent logout: always clear access cookie even if session was already expired
  }

  const response = NextResponse.json({ signedOut: true });
  response.cookies.set(
    ACCESS_CONTEXT_COOKIE_NAME,
    "",
    getExpiredAccessContextCookieOptions()
  );
  return response;
}
