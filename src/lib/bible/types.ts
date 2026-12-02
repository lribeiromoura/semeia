export interface BibleTranslation {
  code: string;
  name: string;
  language: string;
}

export interface BibleVerse {
  verse: number;
  text: string;
}

export interface BibleChapterResult {
  provider: string;
  translation: string;
  bookNumber: number;
  chapter: number;
  verses: BibleVerse[];
}

export type BibleProviderErrorCode =
  | "INVALID_REFERENCE"
  | "INVALID_TRANSLATION"
  | "TRANSLATION_UNAVAILABLE"
  | "BIBLE_PROVIDER_UNAVAILABLE";

export class BibleProviderError extends Error {
  public readonly code: BibleProviderErrorCode;
  public readonly status: number;

  constructor(code: BibleProviderErrorCode, message: string, status: number) {
    super(message);
    this.name = "BibleProviderError";
    this.code = code;
    this.status = status;
  }
}

export interface BibleProvider {
  readonly id: string;
  getTranslations(): Promise<BibleTranslation[]>;
  getChapter(
    translation: string,
    bookNumber: number,
    chapter: number
  ): Promise<BibleChapterResult>;
}

export const DEFAULT_TRANSLATION_CODE = "NVT";

/**
 * Traduções em Português do Brasil ativas na Bolls.life API
 * (NVI/NVIPT foram removidas por copyright pela Biblica Inc. na Bolls.life).
 */
export const DEFAULT_PT_BR_TRANSLATIONS: readonly BibleTranslation[] = [
  { code: "NVT", name: "Nova Versão Transformadora", language: "pt-BR" },
  { code: "NAA", name: "Nova Almeida Atualizada", language: "pt-BR" },
  { code: "ARA", name: "Almeida Revista e Atualizada", language: "pt-BR" },
  { code: "NTLH", name: "Nova Tradução na Linguagem de Hoje", language: "pt-BR" },
  { code: "ACF11", name: "Almeida Corrigida Fiel", language: "pt-BR" },
  { code: "ARC09", name: "Almeida Revista e Corrigida", language: "pt-BR" },
  { code: "KJA", name: "King James Atualizada", language: "pt-BR" },
  { code: "ALM21", name: "Almeida Século 21", language: "pt-BR" },
];

const TRANSLATION_ALIASES: Record<string, string> = {
  NVI: "NVT",
  NVIPT: "NVT",
  ACF: "ACF11",
  ARC: "ARC09",
};

export const ALLOWED_TRANSLATION_CODES: ReadonlySet<string> = new Set(
  DEFAULT_PT_BR_TRANSLATIONS.map((t) => t.code)
);

export function normalizeTranslationCode(code: string | null | undefined): string {
  const upper = (code ?? "").trim().toUpperCase();
  if (!upper) return DEFAULT_TRANSLATION_CODE;
  return TRANSLATION_ALIASES[upper] ?? upper;
}

export function isAllowedTranslationCode(code: string | null | undefined): boolean {
  const normalized = normalizeTranslationCode(code);
  return ALLOWED_TRANSLATION_CODES.has(normalized);
}
