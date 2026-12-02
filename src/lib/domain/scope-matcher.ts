import {
  BIBLE_BOOKS,
  NT_TOTAL_CHAPTERS,
  OT_TOTAL_CHAPTERS,
  TOTAL_BIBLE_CHAPTERS,
  chapterKey,
  expandBookChapters,
  getBookByNumber,
  isValidChapterRef,
  type ChapterRef,
} from "@/lib/bible/catalog";
import { getCuratedPlanChapters } from "@/lib/bible/plans";
import type { ScopeConfig } from "./validators";

export function isChapterInScope(ref: ChapterRef, scope: ScopeConfig): boolean {
  if (!isValidChapterRef(ref)) return false;

  switch (scope.kind) {
    case "free_consistency":
    case "whole_bible":
      return true;

    case "testament": {
      const book = getBookByNumber(ref.book);
      return book?.testament === scope.testament;
    }

    case "books":
      return scope.bookNumbers.includes(ref.book);

    case "chapters": {
      const key = chapterKey(ref);
      return scope.chapters.some((c) => chapterKey(c) === key);
    }

    case "reading_plan": {
      const planChapters = getCuratedPlanChapters(scope.planSlug);
      const key = chapterKey(ref);
      return planChapters.some((c) => chapterKey(c) === key);
    }

    case "collective_goal": {
      const baseScope = scope.baseScope ?? "any";
      if (baseScope === "any") return true;
      if (baseScope === "OT" || baseScope === "NT") {
        const book = getBookByNumber(ref.book);
        return book?.testament === baseScope;
      }
      if (baseScope === "books") {
        return (scope.bookNumbers ?? []).includes(ref.book);
      }
      return true;
    }
  }
}

export function getMatchedChaptersForChallenge(
  chapters: ChapterRef[],
  scope: ScopeConfig
): ChapterRef[] {
  return chapters.filter((ref) => isChapterInScope(ref, scope));
}

export function getScopeTotalChapters(scope: ScopeConfig): number | null {
  switch (scope.kind) {
    case "free_consistency":
    case "collective_goal":
      return null;

    case "whole_bible":
      return TOTAL_BIBLE_CHAPTERS;

    case "testament":
      return scope.testament === "OT" ? OT_TOTAL_CHAPTERS : NT_TOTAL_CHAPTERS;

    case "books": {
      const uniqueBooks = [...new Set(scope.bookNumbers)];
      return uniqueBooks.reduce((sum, num) => {
        const book = getBookByNumber(num);
        return sum + (book?.totalChapters ?? 0);
      }, 0);
    }

    case "chapters": {
      const uniqueKeys = new Set(scope.chapters.map(chapterKey));
      return uniqueKeys.size;
    }

    case "reading_plan": {
      const planChapters = getCuratedPlanChapters(scope.planSlug);
      const uniqueKeys = new Set(planChapters.map(chapterKey));
      return uniqueKeys.size;
    }
  }
}

export function getOrderedScopeChapters(scope: ScopeConfig): ChapterRef[] {
  switch (scope.kind) {
    case "whole_bible":
      return expandBookChapters(BIBLE_BOOKS.map((b) => b.number));

    case "testament":
      return expandBookChapters(
        BIBLE_BOOKS.filter((b) => b.testament === scope.testament).map(
          (b) => b.number
        )
      );

    case "books":
      return expandBookChapters([...new Set(scope.bookNumbers)]);

    case "chapters":
      return scope.chapters;

    case "reading_plan":
      return getCuratedPlanChapters(scope.planSlug);

    case "collective_goal":
      if (scope.baseScope === "OT" || scope.baseScope === "NT") {
        return expandBookChapters(
          BIBLE_BOOKS.filter((b) => b.testament === scope.baseScope).map(
            (b) => b.number
          )
        );
      }
      if (scope.baseScope === "books" && scope.bookNumbers?.length) {
        return expandBookChapters([...new Set(scope.bookNumbers)]);
      }
      return [];

    case "free_consistency":
      return [];
  }
}

export function calculateScopeProgress(
  readChapters: ChapterRef[],
  scope: ScopeConfig
): {
  uniqueChapters: number;
  totalChapters: number | null;
  percent: number | null;
} {
  const validMatched = getMatchedChaptersForChallenge(readChapters, scope);
  const uniqueKeys = new Set(validMatched.map(chapterKey));
  const totalChapters = getScopeTotalChapters(scope);

  if (totalChapters === null || totalChapters === 0) {
    return {
      uniqueChapters: uniqueKeys.size,
      totalChapters,
      percent: null,
    };
  }

  const percent = Number(
    Math.min(100, (uniqueKeys.size / totalChapters) * 100).toFixed(1)
  );

  return {
    uniqueChapters: uniqueKeys.size,
    totalChapters,
    percent,
  };
}

export function suggestNextChapter(
  readChapters: ChapterRef[],
  scope: ScopeConfig
): ChapterRef | null {
  const ordered = getOrderedScopeChapters(scope);
  if (ordered.length === 0) {
    return { book: 43, chapter: 1 }; // Sugestão acolhedora padrão: João 1
  }

  const readSet = new Set(readChapters.map(chapterKey));
  const nextUnread = ordered.find((ref) => !readSet.has(chapterKey(ref)));
  return nextUnread ?? null;
}
