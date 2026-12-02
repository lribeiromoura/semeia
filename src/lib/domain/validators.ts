import { z } from "zod";
import { isValidChapterRef } from "@/lib/bible/catalog";
import { DEFAULT_TIMEZONE, isValidIanaTimezone } from "./timezone";

export const chapterRefSchema = z
  .object({
    book: z.number().int().min(1).max(66),
    chapter: z.number().int().min(1).max(150),
  })
  .refine((ref) => isValidChapterRef(ref), {
    message: "Referência bíblica inválida (livro ou capítulo inexistente).",
  });

export const scopeConfigSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("free_consistency") }),
  z.object({ kind: z.literal("whole_bible") }),
  z.object({
    kind: z.literal("testament"),
    testament: z.enum(["OT", "NT"]),
  }),
  z.object({
    kind: z.literal("books"),
    bookNumbers: z.array(z.number().int().min(1).max(66)).min(1),
  }),
  z.object({
    kind: z.literal("chapters"),
    chapters: z.array(chapterRefSchema).min(1),
  }),
  z.object({
    kind: z.literal("reading_plan"),
    planSlug: z.string().min(1),
  }),
  z.object({
    kind: z.literal("collective_goal"),
    baseScope: z.enum(["any", "OT", "NT", "books"]).default("any"),
    bookNumbers: z.array(z.number().int().min(1).max(66)).optional(),
  }),
]);

export type ScopeConfig = z.infer<typeof scopeConfigSchema>;

export const bonusScoringConfigSchema = z.object({
  pointsPerChapter: z.number().int().min(1).max(100).default(10),
  dailyChapterCap: z.number().int().min(1).max(50).default(3),
  streakBonus: z.number().int().min(0).max(100).default(5),
  reflectionBonus: z.number().int().min(0).max(100).default(5),
});

export type BonusScoringConfig = z.infer<typeof bonusScoringConfigSchema>;

export const createChallengeSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, "O título deve ter pelo menos 2 caracteres.")
      .max(80, "O título deve ter no máximo 80 caracteres."),
    description: z
      .string()
      .trim()
      .max(400, "A descrição deve ter no máximo 400 caracteres.")
      .nullable()
      .optional(),
    challengeType: z.enum([
      "free_consistency",
      "whole_bible",
      "testament",
      "books",
      "chapters",
      "reading_plan",
      "collective_goal",
    ]),
    scopeConfig: scopeConfigSchema,
    readingPlanId: z.string().uuid().nullable().optional(),
    scoringMode: z.enum(["active_days", "chapters_read", "bonus_points"]),
    scoringConfig: bonusScoringConfigSchema.partial().optional().default({}),
    dailyMinChapters: z.number().int().min(1).max(50).default(1),
    collectiveGoalChapters: z
      .number()
      .int()
      .positive("A meta coletiva deve ser maior que zero.")
      .nullable()
      .optional(),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inicial inválida."),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data final inválida."),
    timezone: z
      .string()
      .default(DEFAULT_TIMEZONE)
      .refine((tz) => isValidIanaTimezone(tz), {
        message: "Fuso horário IANA inválido.",
      }),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: "A data de término deve ser igual ou posterior à data de início.",
    path: ["endDate"],
  })
  .refine(
    (data) =>
      data.challengeType !== "collective_goal" ||
      (data.collectiveGoalChapters != null && data.collectiveGoalChapters > 0),
    {
      message: "Informe a meta coletiva de capítulos para esta modalidade.",
      path: ["collectiveGoalChapters"],
    }
  );

export type CreateChallengeInput = z.infer<typeof createChallengeSchema>;

export const updateChallengeSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "O título deve ter pelo menos 2 caracteres.")
    .max(80, "O título deve ter no máximo 80 caracteres."),
  description: z
    .string()
    .trim()
    .max(400, "A descrição deve ter no máximo 400 caracteres.")
    .nullable()
    .optional(),
});

export const profileUpdateSchema = z.object({
  display_name: z
    .string()
    .trim()
    .min(2, "Informe seu nome de exibição (mínimo 2 caracteres).")
    .max(80, "Nome de exibição deve ter no máximo 80 caracteres."),
  preferred_translation: z
    .string()
    .trim()
    .min(2)
    .max(16)
    .default("NVI"),
  theme_preference: z.enum(["light", "dark", "system"]).default("system"),
  avatar_path: z.string().nullable().optional(),
});

export const createReadingSchema = z.object({
  chapters: z
    .array(chapterRefSchema)
    .min(1, "Selecione pelo menos 1 capítulo lido."),
  translationCode: z.string().trim().min(2).max(16).default("NVI"),
  source: z.enum(["in_app", "physical"]),
  targetChallenges: z
    .array(
      z.object({
        challengeId: z.string().uuid(),
        highlightedVerseRef: z.string().trim().max(120).nullable().optional(),
        highlightedVerseText: z.string().trim().max(1000).nullable().optional(),
        reflection: z
          .string()
          .trim()
          .max(500, "A reflexão deve ter no máximo 500 caracteres.")
          .nullable()
          .optional(),
        photoPath: z.string().trim().max(400).nullable().optional(),
      })
    )
    .default([]),
});

export type CreateReadingInput = z.infer<typeof createReadingSchema>;

export const reactionToggleSchema = z.object({
  reactionType: z.enum(["amen", "fire", "heart", "insight"]),
});

export const createCommentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Escreva um comentário antes de enviar.")
    .max(300, "O comentário deve ter no máximo 300 caracteres."),
});

export function sanitizeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) {
    return "/";
  }
  return next;
}
