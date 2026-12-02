import { describe, expect, it, vi } from "vitest";
import { sanitizeVerseHtml } from "@/lib/bible/sanitizer";
import { BollsLifeProvider } from "@/lib/bible/providers/bolls-life";
import { isAllowedTranslationCode } from "@/lib/bible/types";

describe("bible-adapter — sanitizer e BollsLifeProvider", () => {
  it("sanitiza tags HTML, números Strong (<S>...</S>) e entidades preservando o texto", () => {
    const raw =
      "Porque Deus<S>2316</S> tanto amou<br/>o <i>mundo</i> &amp; deu o seu Filho&nbsp;unigênito.";
    expect(sanitizeVerseHtml(raw)).toBe(
      "Porque Deus tanto amou o mundo & deu o seu Filho unigênito."
    );
  });

  it("busca capítulo na Bolls.life e normaliza versículos limpos", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [
        { verse: 1, text: "Havia um fariseu<S>5330</S> chamado Nicodemos." },
        { verse: 16, text: "Porque Deus tanto amou o <i>mundo</i>..." },
      ],
    });

    const provider = new BollsLifeProvider({
      baseUrl: "https://bolls.life",
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    const chapter = await provider.getChapter("NVT", 43, 3);
    expect(mockFetch).toHaveBeenCalledWith(
      "https://bolls.life/get-text/NVT/43/3/",
      expect.any(Object)
    );
    expect(chapter.translation).toBe("NVT");
    expect(chapter.bookNumber).toBe(43);
    expect(chapter.chapter).toBe(3);
    expect(chapter.verses).toEqual([
      { verse: 1, text: "Havia um fariseu chamado Nicodemos." },
      { verse: 16, text: "Porque Deus tanto amou o mundo..." },
    ]);
  });

  it("lança erro TRANSLATION_UNAVAILABLE quando a API retorna 404 ou lista vazia", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => [],
    });

    const provider = new BollsLifeProvider({
      baseUrl: "https://bolls.life",
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    await expect(provider.getChapter("INVALIDA", 43, 3)).rejects.toMatchObject({
      code: "TRANSLATION_UNAVAILABLE",
    });
  });

  it("lança erro BIBLE_PROVIDER_UNAVAILABLE quando o provedor falha com erro de rede/500", async () => {
    const mockFetch = vi.fn().mockRejectedValue(new Error("Network error"));

    const provider = new BollsLifeProvider({
      baseUrl: "https://bolls.life",
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    await expect(provider.getChapter("NVT", 43, 3)).rejects.toMatchObject({
      code: "BIBLE_PROVIDER_UNAVAILABLE",
    });
  });

  it("normaliza NVI/ACF legados e bloqueia aviso de copyright da Biblica Inc.", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [
        {
          verse: 1,
          text: "Biblica, Inc. me prohibió usar la traducción NIV; Bolls.life se desarrolla...",
        },
      ],
    });

    const provider = new BollsLifeProvider({
      baseUrl: "https://bolls.life",
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    await expect(provider.getChapter("NVI", 42, 1)).rejects.toMatchObject({
      code: "TRANSLATION_UNAVAILABLE",
    });
    expect(mockFetch).toHaveBeenCalledWith(
      "https://bolls.life/get-text/NVT/42/1/",
      expect.any(Object)
    );
  });

  it("valida allowlist explícita de traduções bíblicas suportadas", () => {
    expect(isAllowedTranslationCode("NVT")).toBe(true);
    expect(isAllowedTranslationCode("NVI")).toBe(true); // alias normalizado para NVT
    expect(isAllowedTranslationCode("ARA")).toBe(true);
    expect(isAllowedTranslationCode("INVALIDA")).toBe(false);
    expect(isAllowedTranslationCode("../../etc/passwd")).toBe(false);
  });
});
