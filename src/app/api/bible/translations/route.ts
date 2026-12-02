import { NextResponse } from "next/server";
import { listAvailableTranslations } from "@/lib/bible/service";
import { apiError } from "@/lib/api/responses";

export async function GET() {
  try {
    const payload = await listAvailableTranslations();
    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch {
    return apiError(
      "BIBLE_PROVIDER_UNAVAILABLE",
      "Não foi possível listar as traduções da Bíblia no momento.",
      503
    );
  }
}
