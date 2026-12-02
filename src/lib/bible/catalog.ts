export type Testament = "OT" | "NT";

export interface BibleBook {
  number: number;
  name: string;
  abbrev: string;
  testament: Testament;
  totalChapters: number;
}

export interface ChapterRef {
  book: number;
  chapter: number;
}

export const BIBLE_BOOKS: readonly BibleBook[] = [
  // Antigo Testamento (1..39)
  { number: 1, name: "Gênesis", abbrev: "Gn", testament: "OT", totalChapters: 50 },
  { number: 2, name: "Êxodo", abbrev: "Êx", testament: "OT", totalChapters: 40 },
  { number: 3, name: "Levítico", abbrev: "Lv", testament: "OT", totalChapters: 27 },
  { number: 4, name: "Números", abbrev: "Nm", testament: "OT", totalChapters: 36 },
  { number: 5, name: "Deuteronômio", abbrev: "Dt", testament: "OT", totalChapters: 34 },
  { number: 6, name: "Josué", abbrev: "Js", testament: "OT", totalChapters: 24 },
  { number: 7, name: "Juízes", abbrev: "Jz", testament: "OT", totalChapters: 21 },
  { number: 8, name: "Rute", abbrev: "Rt", testament: "OT", totalChapters: 4 },
  { number: 9, name: "1 Samuel", abbrev: "1Sm", testament: "OT", totalChapters: 31 },
  { number: 10, name: "2 Samuel", abbrev: "2Sm", testament: "OT", totalChapters: 24 },
  { number: 11, name: "1 Reis", abbrev: "1Rs", testament: "OT", totalChapters: 22 },
  { number: 12, name: "2 Reis", abbrev: "2Rs", testament: "OT", totalChapters: 25 },
  { number: 13, name: "1 Crônicas", abbrev: "1Cr", testament: "OT", totalChapters: 29 },
  { number: 14, name: "2 Crônicas", abbrev: "2Cr", testament: "OT", totalChapters: 36 },
  { number: 15, name: "Esdras", abbrev: "Ed", testament: "OT", totalChapters: 10 },
  { number: 16, name: "Neemias", abbrev: "Ne", testament: "OT", totalChapters: 13 },
  { number: 17, name: "Ester", abbrev: "Et", testament: "OT", totalChapters: 10 },
  { number: 18, name: "Jó", abbrev: "Jó", testament: "OT", totalChapters: 42 },
  { number: 19, name: "Salmos", abbrev: "Sl", testament: "OT", totalChapters: 150 },
  { number: 20, name: "Provérbios", abbrev: "Pv", testament: "OT", totalChapters: 31 },
  { number: 21, name: "Eclesiastes", abbrev: "Ec", testament: "OT", totalChapters: 12 },
  { number: 22, name: "Cânticos", abbrev: "Ct", testament: "OT", totalChapters: 8 },
  { number: 23, name: "Isaías", abbrev: "Is", testament: "OT", totalChapters: 66 },
  { number: 24, name: "Jeremias", abbrev: "Jr", testament: "OT", totalChapters: 52 },
  { number: 25, name: "Lamentações", abbrev: "Lm", testament: "OT", totalChapters: 5 },
  { number: 26, name: "Ezequiel", abbrev: "Ez", testament: "OT", totalChapters: 48 },
  { number: 27, name: "Daniel", abbrev: "Dn", testament: "OT", totalChapters: 12 },
  { number: 28, name: "Oseias", abbrev: "Os", testament: "OT", totalChapters: 14 },
  { number: 29, name: "Joel", abbrev: "Jl", testament: "OT", totalChapters: 3 },
  { number: 30, name: "Amós", abbrev: "Am", testament: "OT", totalChapters: 9 },
  { number: 31, name: "Obadias", abbrev: "Ob", testament: "OT", totalChapters: 1 },
  { number: 32, name: "Jonas", abbrev: "Jn", testament: "OT", totalChapters: 4 },
  { number: 33, name: "Miqueias", abbrev: "Mq", testament: "OT", totalChapters: 7 },
  { number: 34, name: "Naum", abbrev: "Na", testament: "OT", totalChapters: 3 },
  { number: 35, name: "Habacuque", abbrev: "Hc", testament: "OT", totalChapters: 3 },
  { number: 36, name: "Sofonias", abbrev: "Sf", testament: "OT", totalChapters: 3 },
  { number: 37, name: "Ageu", abbrev: "Ag", testament: "OT", totalChapters: 2 },
  { number: 38, name: "Zacarias", abbrev: "Zc", testament: "OT", totalChapters: 14 },
  { number: 39, name: "Malaquias", abbrev: "Ml", testament: "OT", totalChapters: 4 },

  // Novo Testamento (40..66)
  { number: 40, name: "Mateus", abbrev: "Mt", testament: "NT", totalChapters: 28 },
  { number: 41, name: "Marcos", abbrev: "Mc", testament: "NT", totalChapters: 16 },
  { number: 42, name: "Lucas", abbrev: "Lc", testament: "NT", totalChapters: 24 },
  { number: 43, name: "João", abbrev: "Jo", testament: "NT", totalChapters: 21 },
  { number: 44, name: "Atos", abbrev: "At", testament: "NT", totalChapters: 28 },
  { number: 45, name: "Romanos", abbrev: "Rm", testament: "NT", totalChapters: 16 },
  { number: 46, name: "1 Coríntios", abbrev: "1Co", testament: "NT", totalChapters: 16 },
  { number: 47, name: "2 Coríntios", abbrev: "2Co", testament: "NT", totalChapters: 13 },
  { number: 48, name: "Gálatas", abbrev: "Gl", testament: "NT", totalChapters: 6 },
  { number: 49, name: "Efésios", abbrev: "Ef", testament: "NT", totalChapters: 6 },
  { number: 50, name: "Filipenses", abbrev: "Fp", testament: "NT", totalChapters: 4 },
  { number: 51, name: "Colossenses", abbrev: "Cl", testament: "NT", totalChapters: 4 },
  { number: 52, name: "1 Tessalonicenses", abbrev: "1Ts", testament: "NT", totalChapters: 5 },
  { number: 53, name: "2 Tessalonicenses", abbrev: "2Ts", testament: "NT", totalChapters: 3 },
  { number: 54, name: "1 Timóteo", abbrev: "1Tm", testament: "NT", totalChapters: 6 },
  { number: 55, name: "2 Timóteo", abbrev: "2Tm", testament: "NT", totalChapters: 4 },
  { number: 56, name: "Tito", abbrev: "Tt", testament: "NT", totalChapters: 3 },
  { number: 57, name: "Filemom", abbrev: "Fm", testament: "NT", totalChapters: 1 },
  { number: 58, name: "Hebreus", abbrev: "Hb", testament: "NT", totalChapters: 13 },
  { number: 59, name: "Tiago", abbrev: "Tg", testament: "NT", totalChapters: 5 },
  { number: 60, name: "1 Pedro", abbrev: "1Pe", testament: "NT", totalChapters: 5 },
  { number: 61, name: "2 Pedro", abbrev: "2Pe", testament: "NT", totalChapters: 3 },
  { number: 62, name: "1 João", abbrev: "1Jo", testament: "NT", totalChapters: 5 },
  { number: 63, name: "2 João", abbrev: "2Jo", testament: "NT", totalChapters: 1 },
  { number: 64, name: "3 João", abbrev: "3Jo", testament: "NT", totalChapters: 1 },
  { number: 65, name: "Judas", abbrev: "Jd", testament: "NT", totalChapters: 1 },
  { number: 66, name: "Apocalipse", abbrev: "Ap", testament: "NT", totalChapters: 22 },
] as const;

export const TOTAL_BIBLE_CHAPTERS = BIBLE_BOOKS.reduce(
  (sum, b) => sum + b.totalChapters,
  0
); // 1189

export const OT_TOTAL_CHAPTERS = BIBLE_BOOKS.filter(
  (b) => b.testament === "OT"
).reduce((sum, b) => sum + b.totalChapters, 0); // 929

export const NT_TOTAL_CHAPTERS = BIBLE_BOOKS.filter(
  (b) => b.testament === "NT"
).reduce((sum, b) => sum + b.totalChapters, 0); // 260

const BOOK_MAP = new Map<number, BibleBook>(
  BIBLE_BOOKS.map((book) => [book.number, book])
);

export function getBookByNumber(bookNumber: number): BibleBook | undefined {
  return BOOK_MAP.get(bookNumber);
}

export function isValidChapterRef(ref: ChapterRef): boolean {
  const book = getBookByNumber(ref.book);
  if (!book) return false;
  return (
    Number.isInteger(ref.chapter) &&
    ref.chapter >= 1 &&
    ref.chapter <= book.totalChapters
  );
}

export function chapterKey(ref: ChapterRef): string {
  return `${ref.book}:${ref.chapter}`;
}

export function formatChapterRef(ref: ChapterRef): string {
  const book = getBookByNumber(ref.book);
  return book ? `${book.name} ${ref.chapter}` : `Livro ${ref.book} ${ref.chapter}`;
}

export function formatChapterList(refs: ChapterRef[]): string {
  if (refs.length === 0) return "";
  if (refs.length === 1) return formatChapterRef(refs[0]);

  const grouped = new Map<number, number[]>();
  for (const ref of refs) {
    const list = grouped.get(ref.book) ?? [];
    list.push(ref.chapter);
    grouped.set(ref.book, list);
  }

  return Array.from(grouped.entries())
    .map(([bookNum, chapters]) => {
      const book = getBookByNumber(bookNum);
      const name = book ? book.name : `Livro ${bookNum}`;
      const sorted = [...new Set(chapters)].sort((a, b) => a - b);
      if (sorted.length === 1) return `${name} ${sorted[0]}`;
      const isContiguous = sorted.every(
        (ch, idx) => idx === 0 || ch === sorted[idx - 1] + 1
      );
      if (isContiguous) {
        return `${name} ${sorted[0]}–${sorted[sorted.length - 1]}`;
      }
      return `${name} ${sorted.join(", ")}`;
    })
    .join(" · ");
}

export function getAdjacentChapters(ref: ChapterRef): {
  prev: ChapterRef | null;
  next: ChapterRef | null;
} {
  const book = getBookByNumber(ref.book);
  if (!book) return { prev: null, next: null };

  let prev: ChapterRef | null = null;
  if (ref.chapter > 1) {
    prev = { book: ref.book, chapter: ref.chapter - 1 };
  } else if (ref.book > 1) {
    const prevBook = getBookByNumber(ref.book - 1);
    if (prevBook) {
      prev = { book: prevBook.number, chapter: prevBook.totalChapters };
    }
  }

  let next: ChapterRef | null = null;
  if (ref.chapter < book.totalChapters) {
    next = { book: ref.book, chapter: ref.chapter + 1 };
  } else if (ref.book < 66) {
    next = { book: ref.book + 1, chapter: 1 };
  }

  return { prev, next };
}

export function expandBookChapters(bookNumbers: number[]): ChapterRef[] {
  const result: ChapterRef[] = [];
  for (const bookNumber of bookNumbers) {
    const book = getBookByNumber(bookNumber);
    if (!book) continue;
    for (let chapter = 1; chapter <= book.totalChapters; chapter++) {
      result.push({ book: book.number, chapter });
    }
  }
  return result;
}
