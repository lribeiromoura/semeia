import { sanitizeVerseHtml } from "../sanitizer";
import {
  BibleProviderError,
  DEFAULT_PT_BR_TRANSLATIONS,
  normalizeTranslationCode,
  type BibleChapterResult,
  type BibleProvider,
  type BibleTranslation,
} from "../types";

interface BollsVersePayload {
  verse: number;
  text: string;
}

export interface BollsLifeProviderOptions {
  baseUrl?: string;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

export class BollsLifeProvider implements BibleProvider {
  public readonly id = "bolls-life";
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: BollsLifeProviderOptions = {}) {
    this.baseUrl = (
      options.baseUrl ??
      process.env.BIBLE_PROVIDER_BASE_URL ??
      "https://bolls.life"
    ).replace(/\/+$/, "");
    this.fetchFn = options.fetchFn ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 8000;
  }

  async getTranslations(): Promise<BibleTranslation[]> {
    return [...DEFAULT_PT_BR_TRANSLATIONS];
  }

  async getChapter(
    translation: string,
    bookNumber: number,
    chapter: number
  ): Promise<BibleChapterResult> {
    const normalizedTranslation = normalizeTranslationCode(translation);
    const url = `${this.baseUrl}/get-text/${encodeURIComponent(
      normalizedTranslation
    )}/${bookNumber}/${chapter}/`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchFn(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal,
        next: { revalidate: 86400 },
      } as RequestInit);

      if (response.status === 404) {
        throw new BibleProviderError(
          "TRANSLATION_UNAVAILABLE",
          `A tradução ${normalizedTranslation} não está disponível para este capítulo.`,
          404
        );
      }

      if (!response.ok) {
        throw new BibleProviderError(
          "BIBLE_PROVIDER_UNAVAILABLE",
          "O serviço de texto bíblico está temporariamente indisponível.",
          503
        );
      }

      const data = (await response.json()) as unknown;
      if (!Array.isArray(data) || data.length === 0) {
        throw new BibleProviderError(
          "TRANSLATION_UNAVAILABLE",
          `Nenhum versículo encontrado para ${normalizedTranslation} neste capítulo.`,
          404
        );
      }

      const verses = (data as BollsVersePayload[])
        .filter(
          (item) =>
            typeof item?.verse === "number" && typeof item?.text === "string"
        )
        .map((item) => ({
          verse: item.verse,
          text: sanitizeVerseHtml(item.text),
        }))
        .sort((a, b) => a.verse - b.verse);

      if (verses.length === 0) {
        throw new BibleProviderError(
          "TRANSLATION_UNAVAILABLE",
          `Capítulo indisponível na tradução ${normalizedTranslation}.`,
          404
        );
      }

      // Guard against copyright takedown placeholder messages returned as verse 1
      if (
        verses.length === 1 &&
        /biblica,\s*inc\.|bolls\.life se desarrolla/i.test(verses[0].text)
      ) {
        throw new BibleProviderError(
          "TRANSLATION_UNAVAILABLE",
          `A tradução ${normalizedTranslation} foi restringida pelo provedor. Selecione NVT, NAA, ARA ou NTLH.`,
          404
        );
      }

      return {
        provider: this.id,
        translation: normalizedTranslation,
        bookNumber,
        chapter,
        verses,
      };
    } catch (error) {
      if (error instanceof BibleProviderError) {
        throw error;
      }
      throw new BibleProviderError(
        "BIBLE_PROVIDER_UNAVAILABLE",
        "Não foi possível carregar o capítulo agora. Você pode tentar novamente ou registrar sua leitura física.",
        503
      );
    } finally {
      clearTimeout(timer);
    }
  }
}
