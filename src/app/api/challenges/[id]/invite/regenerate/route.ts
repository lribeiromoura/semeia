import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { apiError } from "@/lib/api/responses";

function generateRandomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return apiError("UNAUTHORIZED", "Faça login para regenerar o convite.", 401);
  }

  const { id } = await context.params;

  const { data: membership } = await supabase
    .from("challenge_members")
    .select("role")
    .eq("challenge_id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (membership?.role !== "admin") {
    return apiError(
      "FORBIDDEN",
      "Apenas administradores podem regenerar o código de convite.",
      403
    );
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const nextCode = generateRandomCode();
    const { data, error } = await supabase
      .from("challenges")
      .update({ invite_code: nextCode })
      .eq("id", id)
      .select("id, invite_code")
      .single();

    if (!error && data) {
      return NextResponse.json({
        challengeId: data.id,
        inviteCode: data.invite_code,
      });
    }
  }

  return apiError(
    "REGENERATE_FAILED",
    "Não foi possível gerar um novo código. Tente novamente.",
    500
  );
}
