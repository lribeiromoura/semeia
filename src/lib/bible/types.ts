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

export const DEFAULT_PT_BR_TRANSLATIONS: readonly BibleTranslation[] = [
  { code: "NVI", name: "Nova Versão Internacional", language: "pt-BR" },
  { code: "ARA", name: "Almeida Revista e Atualizada", language: "pt-BR" },
  { code: "ACF", name: "Almeida Corrigida Fiel", language: "pt-BR" },
  { code: "NTLH", name: "Nova Tradução na Linguagem de Hoje", language: "pt-BR" },
  { code: "NAA", name: "Nova Almeida Atualizada", language: "pt-BR" },
];
