import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { requireApprovedUser } from "@/lib/security/access";
import { consumeRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import { sanitizeImageBuffer } from "@/lib/security/image-sanitizer";
import { createAdminClient } from "@/lib/supabase/admin";
import { invalidateSignedUrlCache } from "@/lib/supabase/storage";
import { apiError, rateLimitError } from "@/lib/api/responses";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB

export async function POST(request: Request) {
  const auth = await requireApprovedUser(
    "Faça login para enviar sua foto de perfil."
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

    if (!(file instanceof File)) {
      return apiError("MISSING_FILE", "Envie uma imagem válida.", 400);
    }

    const rawBuffer = Buffer.from(await file.arrayBuffer());
    const sanitized = await sanitizeImageBuffer(rawBuffer, {
      maxBytes: MAX_AVATAR_BYTES,
      maxDimension: 512,
    });

    const storagePath = `${user.id}/avatar.${sanitized.extension}`;
    const admin = createAdminClient();

    const { error: uploadError } = await admin.storage
      .from("avatars")
      .upload(storagePath, sanitized.buffer, {
        contentType: sanitized.contentType,
        upsert: true,
      });

    if (uploadError) {
      return apiError(
        "UPLOAD_FAILED",
        "Não foi possível salvar sua foto de perfil.",
        500
      );
    }

    invalidateSignedUrlCache("avatars", storagePath);
    revalidatePath("/");
    revalidatePath("/perfil");

    const { data: signed } = await supabase.storage
      .from("avatars")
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
      return apiError("FILE_TOO_LARGE", "O avatar deve ter no máximo 2 MB.", 400);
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
