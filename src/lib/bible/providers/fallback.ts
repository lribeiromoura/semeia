import {
  BibleProviderError,
  DEFAULT_PT_BR_TRANSLATIONS,
  type BibleChapterResult,
  type BibleProvider,
  type BibleTranslation,
} from "../types";
import { BollsLifeProvider } from "./bolls-life";

/**
 * Fallback / factory adapter configurable via BIBLE_PROVIDER env var.
 * Allows swapping providers cleanly without touching UI or domain layers (Constitution Principle III).
 */
export class UnavailableBibleProvider implements BibleProvider {
  public readonly id = "unavailable";

  async getTranslations(): Promise<BibleTranslation[]> {
    return [...DEFAULT_PT_BR_TRANSLATIONS];
  }

  async getChapter(): Promise<BibleChapterResult> {
    throw new BibleProviderError(
      "BIBLE_PROVIDER_UNAVAILABLE",
      "Provedor da Bíblia indisponível no momento. Registre sua leitura física para manter sua ofensiva.",
      503
    );
  }
}

export function getActiveBibleProvider(): BibleProvider {
  const configured = (process.env.BIBLE_PROVIDER ?? "bolls-life").toLowerCase();
  switch (configured) {
    case "bolls-life":
      return new BollsLifeProvider();
    case "unavailable":
      return new UnavailableBibleProvider();
    default:
      return new BollsLifeProvider();
  }
}
