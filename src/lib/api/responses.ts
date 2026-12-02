import { NextResponse } from "next/server";
import { ZodError } from "zod";

export function apiError(
  code: string,
  message: string,
  status: number,
  extraHeaders?: Record<string, string>
) {
  return NextResponse.json(
    {
      error: {
        code,
        message,
      },
    },
    {
      status,
      headers: extraHeaders,
    }
  );
}

export function handleZodError(error: ZodError) {
  const first = error.issues[0];
  return apiError(
    "VALIDATION_ERROR",
    first?.message ?? "Dados inválidos enviados na requisição.",
    400
  );
}

export function forbiddenError(
  message = "Você não tem permissão para realizar esta ação."
) {
  return apiError("FORBIDDEN", message, 403);
}

export function notApprovedError() {
  return apiError(
    "ACCOUNT_NOT_APPROVED",
    "Sua conta precisa ser aprovada pelo administrador para acessar este recurso.",
    403
  );
}

export function rateLimitError(retryAfterSeconds: number) {
  const seconds = Math.max(1, Math.ceil(retryAfterSeconds));
  return apiError(
    "RATE_LIMITED",
    `Muitas tentativas em sequência. Aguarde ${seconds}s e tente novamente.`,
    429,
    { "Retry-After": String(seconds) }
  );
}
