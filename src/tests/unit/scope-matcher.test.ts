import { describe, expect, it } from "vitest";
import {
  getMatchedChaptersForChallenge,
  getScopeTotalChapters,
  calculateScopeProgress,
  suggestNextChapter,
} from "@/lib/domain/scope-matcher";
import {
  NT_TOTAL_CHAPTERS,
  OT_TOTAL_CHAPTERS,
  TOTAL_BIBLE_CHAPTERS,
} from "@/lib/bible/catalog";

describe("scope-matcher — 6 modalidades de desafio", () => {
  it("1. free_consistency aceita qualquer capítulo válido da Bíblia", () => {
    const scope = { kind: "free_consistency" as const };
    const matched = getMatchedChaptersForChallenge(
      [
        { book: 1, chapter: 1 },
        { book: 43, chapter: 3 },
      ],
      scope
    );
    expect(matched).toHaveLength(2);
    expect(getScopeTotalChapters(scope)).toBeNull();
  });

  it("2a. whole_bible aceita toda a Bíblia e calcula total = 1189", () => {
    const scope = { kind: "whole_bible" as const };
    expect(getScopeTotalChapters(scope)).toBe(TOTAL_BIBLE_CHAPTERS);
    const progress = calculateScopeProgress(
      [
        { book: 1, chapter: 1 },
        { book: 1, chapter: 1 }, // duplicado não dobra %
        { book: 1, chapter: 2 },
      ],
      scope
    );
    expect(progress.uniqueChapters).toBe(2);
    expect(progress.totalChapters).toBe(TOTAL_BIBLE_CHAPTERS);
    expect(progress.percent).toBeCloseTo((2 / TOTAL_BIBLE_CHAPTERS) * 100, 1);
  });

  it("2b. testament filtra corretamente AT vs NT", () => {
    const otScope = { kind: "testament" as const, testament: "OT" as const };
    const ntScope = { kind: "testament" as const, testament: "NT" as const };

    expect(getScopeTotalChapters(otScope)).toBe(OT_TOTAL_CHAPTERS);
    expect(getScopeTotalChapters(ntScope)).toBe(NT_TOTAL_CHAPTERS);

    const refs = [
      { book: 19, chapter: 23 }, // Salmos (OT)
      { book: 43, chapter: 3 }, // João (NT)
    ];
    expect(getMatchedChaptersForChallenge(refs, otScope)).toEqual([
      { book: 19, chapter: 23 },
    ]);
    expect(getMatchedChaptersForChallenge(refs, ntScope)).toEqual([
      { book: 43, chapter: 3 },
    ]);
  });

  it("3. books filtra apenas livros selecionados e sugere o próximo capítulo não lido", () => {
    const scope = { kind: "books" as const, bookNumbers: [43] }; // João (21 caps)
    expect(getScopeTotalChapters(scope)).toBe(21);

    const matched = getMatchedChaptersForChallenge(
      [
        { book: 43, chapter: 1 },
        { book: 20, chapter: 1 }, // Provérbios fora
      ],
      scope
    );
    expect(matched).toEqual([{ book: 43, chapter: 1 }]);

    const next = suggestNextChapter(
      [
        { book: 43, chapter: 1 },
        { book: 43, chapter: 2 },
      ],
      scope
    );
    expect(next).toEqual({ book: 43, chapter: 3 });
  });

  it("4. chapters aceita apenas os capítulos explícitos", () => {
    const scope = {
      kind: "chapters" as const,
      chapters: [
        { book: 19, chapter: 23 },
        { book: 19, chapter: 91 },
        { book: 43, chapter: 3 },
      ],
    };
    expect(getScopeTotalChapters(scope)).toBe(3);

    const matched = getMatchedChaptersForChallenge(
      [
        { book: 19, chapter: 23 },
        { book: 19, chapter: 24 },
      ],
      scope
    );
    expect(matched).toEqual([{ book: 19, chapter: 23 }]);
    expect(suggestNextChapter([{ book: 19, chapter: 23 }], scope)).toEqual({
      book: 19,
      chapter: 91,
    });
  });

  it("5. reading_plan usa os capítulos do plano curado (ex.: parabolas-milagres-21)", () => {
    const scope = {
      kind: "reading_plan" as const,
      planSlug: "parabolas-milagres-21",
    };
    expect(getScopeTotalChapters(scope)).toBe(21);

    const matched = getMatchedChaptersForChallenge(
      [
        { book: 40, chapter: 13 }, // Dia 1
        { book: 1, chapter: 1 }, // Fora
      ],
      scope
    );
    expect(matched).toEqual([{ book: 40, chapter: 13 }]);
    expect(suggestNextChapter([{ book: 40, chapter: 13 }], scope)).toEqual({
      book: 43,
      chapter: 2,
    });
  });

  it("6. collective_goal respeita baseScope (any, OT, NT ou books)", () => {
    const anyScope = { kind: "collective_goal" as const, baseScope: "any" as const };
    expect(
      getMatchedChaptersForChallenge([{ book: 1, chapter: 1 }], anyScope)
    ).toHaveLength(1);

    const booksScope = {
      kind: "collective_goal" as const,
      baseScope: "books" as const,
      bookNumbers: [20],
    };
    expect(
      getMatchedChaptersForChallenge(
        [
          { book: 20, chapter: 5 },
          { book: 43, chapter: 3 },
        ],
        booksScope
      )
    ).toEqual([{ book: 20, chapter: 5 }]);
  });
});
