import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireApprovedUser } from "@/lib/security/access";
import { consumeRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import { sanitizeImageBuffer } from "@/lib/security/image-sanitizer";
import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, forbiddenError, rateLimitError } from "@/lib/api/responses";
import { isValidUuid } from "@/lib/domain/validators";

const MAX_CHECKIN_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(request: Request) {
  const auth = await requireApprovedUser(
    "Faça login para enviar foto no check-in."
  );
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;

  const rl = await consumeRateLimit(
    "media_upload",
    user.id,
    RATE_LIMITS.mediaUpload
  );
  if (!rl.allowed) {
    return rateLimitError(rl.retryAfterSeconds);
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const challengeIdRaw = formData.get("challengeId");

    if (typeof challengeIdRaw !== "string" || !isValidUuid(challengeIdRaw)) {
      return apiError("INVALID_ID", "Identificador de desafio inválido.", 400);
    }

    if (!(file instanceof File)) {
      return apiError("MISSING_FILE", "Envie uma imagem válida.", 400);
    }

    // Verify user is an active approved member of the target challenge
    const { data: membership } = await supabase
      .from("challenge_members")
      .select("challenge_id")
      .eq("challenge_id", challengeIdRaw)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!membership) {
      return forbiddenError(
        "Você precisa ser participante deste desafio para enviar fotos."
      );
    }

    const rawBuffer = Buffer.from(await file.arrayBuffer());
    const sanitized = await sanitizeImageBuffer(rawBuffer, {
      maxBytes: MAX_CHECKIN_PHOTO_BYTES,
      maxDimension: 1600,
    });

    const storagePath = `${challengeIdRaw}/${user.id}/${crypto.randomUUID()}.${sanitized.extension}`;
    const admin = createAdminClient();

    const { error: uploadError } = await admin.storage
      .from("checkin-photos")
      .upload(storagePath, sanitized.buffer, {
        contentType: sanitized.contentType,
        upsert: false,
      });

    if (uploadError) {
      return apiError(
        "UPLOAD_FAILED",
        "Não foi possível salvar a foto do check-in.",
        500
      );
    }

    const { data: signed } = await supabase.storage
      .from("checkin-photos")
      .createSignedUrl(storagePath, 3600);

    return NextResponse.json(
      {
        path: storagePath,
        signedUrl: signed?.signedUrl ?? null,
      },
      { status: 201 }
    );
  } catch (err) {
    const code = err instanceof Error ? err.message : "";
    if (code === "FILE_TOO_LARGE") {
      return apiError(
        "FILE_TOO_LARGE",
        "A foto do check-in deve ter no máximo 5 MB.",
        400
      );
    }
    if (code === "INVALID_IMAGE_FORMAT" || code === "EMPTY_FILE") {
      return apiError(
        "INVALID_IMAGE_FORMAT",
        "Arquivo inválido. Envie uma imagem real JPG, PNG ou WebP.",
        400
      );
    }
    return apiError(
      "UPLOAD_FAILED",
      "Não foi possível processar a imagem enviada.",
      400
    );
  }
}
