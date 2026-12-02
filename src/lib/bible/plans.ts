import { BIBLE_BOOKS, type ChapterRef, expandBookChapters } from "./catalog";

export interface CuratedPlanDay {
  dayNumber: number;
  label: string;
  references: ChapterRef[];
}

export interface CuratedPlan {
  slug: string;
  title: string;
  description: string;
  category: "chronological" | "thematic";
  totalDays: number;
  totalChapters: number;
  days: CuratedPlanDay[];
}

function chunkRefsIntoDays(
  refs: ChapterRef[],
  targetDays: number,
  labelPrefix: string
): CuratedPlanDay[] {
  const days: CuratedPlanDay[] = [];
  let cursor = 0;
  for (let day = 1; day <= targetDays && cursor < refs.length; day++) {
    const remainingRefs = refs.length - cursor;
    const remainingDays = targetDays - day + 1;
    const count = Math.ceil(remainingRefs / remainingDays);
    const slice = refs.slice(cursor, cursor + count);
    cursor += count;
    days.push({
      dayNumber: day,
      label: `${labelPrefix} — Dia ${day}`,
      references: slice,
    });
  }
  return days;
}

// Ordem cronológica simplificada dos 66 livros (1.189 capítulos distribuídos em 365 dias)
const CHRONOLOGICAL_BOOK_ORDER: number[] = [
  1, 18, 2, 3, 4, 5, 6, 7, 8, 9, 10, 19, 11, 20, 22, 21, 13, 14, 12,
  29, 32, 30, 28, 23, 33, 34, 36, 35, 24, 25, 31, 27, 26, 15, 37, 38,
  17, 16, 39,
  40, 41, 42, 43, 44, 59, 48, 52, 53, 46, 47, 45, 49, 51, 57, 50, 54,
  56, 60, 58, 55, 61, 65, 62, 63, 64, 66,
];

const chronologicalRefs = expandBookChapters(CHRONOLOGICAL_BOOK_ORDER);
const gospelsRefs = expandBookChapters([40, 41, 42, 43]); // 89 capítulos em 40 dias
const wisdomRefs = expandBookChapters([20, 21]); // 43 capítulos em 31 dias

const PARABLES_MIRACLES_DAYS: CuratedPlanDay[] = [
  { dayNumber: 1, label: "O Semeador e o Reino", references: [{ book: 40, chapter: 13 }] },
  { dayNumber: 2, label: "Bodas de Caná", references: [{ book: 43, chapter: 2 }] },
  { dayNumber: 3, label: "A Pesca Maravilhosa", references: [{ book: 42, chapter: 5 }] },
  { dayNumber: 4, label: "A Tempestade Acalmada", references: [{ book: 41, chapter: 4 }] },
  { dayNumber: 5, label: "A Filha de Jairo", references: [{ book: 41, chapter: 5 }] },
  { dayNumber: 6, label: "A Multiplicação dos Pães", references: [{ book: 43, chapter: 6 }] },
  { dayNumber: 7, label: "O Bom Samaritano", references: [{ book: 42, chapter: 10 }] },
  { dayNumber: 8, label: "A Ovelha, a Dracma e o Filho Pródigo", references: [{ book: 42, chapter: 15 }] },
  { dayNumber: 9, label: "O Rico e Lázaro", references: [{ book: 42, chapter: 16 }] },
  { dayNumber: 10, label: "Os Dez Leprosos", references: [{ book: 42, chapter: 17 }] },
  { dayNumber: 11, label: "A Viúva Persistente e o Fariseu", references: [{ book: 42, chapter: 18 }] },
  { dayNumber: 12, label: "Os Trabalhadores da Vinha", references: [{ book: 40, chapter: 20 }] },
  { dayNumber: 13, label: "A Cura do Cego de Nascença", references: [{ book: 43, chapter: 9 }] },
  { dayNumber: 14, label: "O Bom Pastor", references: [{ book: 43, chapter: 10 }] },
  { dayNumber: 15, label: "A Ressurreição de Lázaro", references: [{ book: 43, chapter: 11 }] },
  { dayNumber: 16, label: "As Dez Virgens e os Talentos", references: [{ book: 40, chapter: 25 }] },
  { dayNumber: 17, label: "A Videira Verdadeira", references: [{ book: 43, chapter: 15 }] },
  { dayNumber: 18, label: "A Cura no Tanque de Betesda", references: [{ book: 43, chapter: 5 }] },
  { dayNumber: 19, label: "O Centurião de Cafarnaum", references: [{ book: 40, chapter: 8 }] },
  { dayNumber: 20, label: "O Servo Impiedoso e o Perdão", references: [{ book: 40, chapter: 18 }] },
  { dayNumber: 21, label: "O Caminho de Emaús", references: [{ book: 42, chapter: 24 }] },
];

export const CURATED_PLANS: readonly CuratedPlan[] = [
  {
    slug: "ordem-cronologica-365",
    title: "Ordem Cronológica 365",
    description:
      "Leia toda a Bíblia em 1 ano seguindo a linha histórica dos acontecimentos de Gênesis a Apocalipse.",
    category: "chronological",
    totalDays: 365,
    totalChapters: chronologicalRefs.length,
    days: chunkRefsIntoDays(chronologicalRefs, 365, "Cronológico"),
  },
  {
    slug: "evangelhos-40",
    title: "Evangelhos em 40 dias",
    description:
      "Caminhe com Jesus por Mateus, Marcos, Lucas e João em 40 dias de leitura diária constante.",
    category: "thematic",
    totalDays: 40,
    totalChapters: gospelsRefs.length,
    days: chunkRefsIntoDays(gospelsRefs, 40, "Evangelhos"),
  },
  {
    slug: "sabedoria-31",
    title: "Sabedoria: Provérbios e Eclesiastes",
    description:
      "Um mês mergulhando na sabedoria prática de Provérbios e nas reflexões profundas de Eclesiastes.",
    category: "thematic",
    totalDays: 31,
    totalChapters: wisdomRefs.length,
    days: chunkRefsIntoDays(wisdomRefs, 31, "Sabedoria"),
  },
  {
    slug: "parabolas-milagres-21",
    title: "Parábolas e Milagres de Jesus",
    description:
      "21 capítulos marcantes dos Evangelhos destacando os ensinos e sinais de Jesus.",
    category: "thematic",
    totalDays: PARABLES_MIRACLES_DAYS.length,
    totalChapters: PARABLES_MIRACLES_DAYS.reduce(
      (sum, d) => sum + d.references.length,
      0
    ),
    days: PARABLES_MIRACLES_DAYS,
  },
];

export function getCuratedPlanBySlug(slug: string): CuratedPlan | undefined {
  return CURATED_PLANS.find((p) => p.slug === slug);
}

export function getCuratedPlanChapters(slug: string): ChapterRef[] {
  const plan = getCuratedPlanBySlug(slug);
  if (!plan) return [];
  return plan.days.flatMap((d) => d.references);
}

export const ALL_BIBLE_REFS: readonly ChapterRef[] = expandBookChapters(
  BIBLE_BOOKS.map((b) => b.number)
);
