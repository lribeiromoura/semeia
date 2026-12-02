import { NextResponse } from "next/server";
import { ZodError } from "zod";

export function apiError(code: string, message: string, status: number) {
  return NextResponse.json(
    {
      error: {
        code,
        message,
      },
    },
    { status }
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
