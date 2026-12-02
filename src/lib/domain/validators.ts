import { z } from "zod";
import { isValidChapterRef, type ChapterRef } from "@/lib/bible/catalog";
import { DEFAULT_TIMEZONE, isValidIanaTimezone } from "./timezone";

export const MAX_CHAPTERS_PER_READING = 30;
export const MAX_TARGET_CHALLENGES_PER_READING = 20;

export const STRICT_UUID_REGEX =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

const SAFE_FILENAME_REGEX = /^[a-zA-Z0-9._-]+$/;

export const uuidSchema = z
  .string()
  .regex(STRICT_UUID_REGEX, "Identificador inválido.");

export function isValidUuid(value: string | null | undefined): value is string {
  return Boolean(value && STRICT_UUID_REGEX.test(value));
}

export function deduplicateChapters(chapters: ChapterRef[]): ChapterRef[] {
  const seen = new Set<string>();
  const unique: ChapterRef[] = [];
  for (const ch of chapters) {
    const key = `${ch.book}:${ch.chapter}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push({ book: ch.book, chapter: ch.chapter });
    }
  }
  return unique;
}

export function isOwnedCheckinPhotoPath(
  photoPath: string,
  challengeId: string,
  userId: string
): boolean {
  if (!isValidUuid(challengeId) || !isValidUuid(userId)) return false;
  if (!photoPath || photoPath.includes("..") || photoPath.includes("\\")) {
    return false;
  }
  const segments = photoPath.split("/");
  if (segments.length !== 3) return false;
  const [segChallenge, segUser, segFile] = segments;
  return (
    segChallenge === challengeId &&
    segUser === userId &&
    SAFE_FILENAME_REGEX.test(segFile)
  );
}

export function isOwnedAvatarPath(avatarPath: string, userId: string): boolean {
  if (!isValidUuid(userId)) return false;
  if (!avatarPath || avatarPath.includes("..") || avatarPath.includes("\\")) {
    return false;
  }
  const segments = avatarPath.split("/");
  if (segments.length !== 2) return false;
  const [segUser, segFile] = segments;
  return segUser === userId && SAFE_FILENAME_REGEX.test(segFile);
}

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
    readingPlanId: uuidSchema.nullable().optional(),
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
  preferred_translation: z.string().trim().min(2).max(16).default("NVT"),
  theme_preference: z.enum(["light", "dark", "system"]).default("system"),
  avatar_path: z.string().nullable().optional(),
});

export const createReadingSchema = z.object({
  chapters: z
    .array(chapterRefSchema)
    .min(1, "Selecione pelo menos 1 capítulo lido.")
    .max(200, "Quantidade excessiva de capítulos enviados.")
    .transform((list) => deduplicateChapters(list))
    .refine((list) => list.length <= MAX_CHAPTERS_PER_READING, {
      message: `Você pode registrar no máximo ${MAX_CHAPTERS_PER_READING} capítulos únicos por envio.`,
    }),
  translationCode: z.string().trim().min(2).max(16).default("NVT"),
  source: z.enum(["in_app", "physical"]),
  targetChallenges: z
    .array(
      z.object({
        challengeId: uuidSchema,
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
    .max(
      MAX_TARGET_CHALLENGES_PER_READING,
      `Você pode publicar em no máximo ${MAX_TARGET_CHALLENGES_PER_READING} desafios por envio.`
    )
    .default([]),
});

export type CreateReadingInput = z.infer<typeof createReadingSchema>;

export const updateCheckinSameDaySchema = z.object({
  reflection: z
    .string()
    .trim()
    .max(500, "A reflexão deve ter no máximo 500 caracteres.")
    .nullable()
    .optional(),
  highlightedVerseRef: z
    .string()
    .trim()
    .max(120, "A referência do versículo deve ter no máximo 120 caracteres.")
    .nullable()
    .optional(),
  highlightedVerseText: z
    .string()
    .trim()
    .max(1000, "O texto do versículo deve ter no máximo 1000 caracteres.")
    .nullable()
    .optional(),
});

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

export const INVITE_CODE_REGEX = /^[A-Z0-9]{4,16}$/;

export function extractInviteCodeFromPath(
  path: string | null | undefined
): string | null {
  if (!path) return null;
  const safe = sanitizeNextPath(path);
  const match = /^\/invite\/([A-Za-z0-9]{4,16})(?:[/?#].*)?$/.exec(safe);
  return match ? match[1].toUpperCase() : null;
}

export const signupSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Informe seu nome (mínimo 2 caracteres).")
    .max(80, "O nome deve ter no máximo 80 caracteres."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Informe um endereço de e-mail válido.")
    .max(254, "Endereço de e-mail muito longo."),
  password: z
    .string()
    .min(8, "A senha deve ter pelo menos 8 caracteres.")
    .max(128, "A senha deve ter no máximo 128 caracteres."),
  acceptPrivacy: z.literal(true, {
    message:
      "É necessário aceitar a Política de Privacidade para criar sua conta.",
  }),
  inviteCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(INVITE_CODE_REGEX, "Código de convite inválido.")
    .nullable()
    .optional(),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, "Informe sua senha atual.")
      .max(128, "Senha inválida."),
    newPassword: z
      .string()
      .min(8, "A nova senha deve ter pelo menos 8 caracteres.")
      .max(128, "A nova senha deve ter no máximo 128 caracteres."),
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: "A nova senha deve ser diferente da senha atual.",
    path: ["newPassword"],
  });

export const inviteJoinSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{4,16}$/, "Código de convite inválido."),
});

export const adminUpdateUserStatusSchema = z.object({
  approvalStatus: z.enum(["approved", "rejected", "blocked"]),
});

export const adminPreapprovedEmailsSchema = z.object({
  emails: z
    .array(
      z
        .string()
        .trim()
        .toLowerCase()
        .email("Um ou mais endereços de e-mail são inválidos.")
        .max(254)
    )
    .min(1, "Informe pelo menos um e-mail.")
    .max(50, "Adicione no máximo 50 e-mails por vez."),
  note: z
    .string()
    .trim()
    .max(120, "A observação deve ter no máximo 120 caracteres.")
    .nullable()
    .optional(),
});

/**
 * Strictly validates internal relative redirect paths to prevent Open Redirects
 * (blocks //evil.com, /\evil.com, backslashes, control characters, schemes, and @).
 */
export function sanitizeNextPath(next: string | null | undefined): string {
  if (!next) return "/";
  const trimmed = next.trim();
  if (!trimmed.startsWith("/")) return "/";
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return "/";
  if (trimmed.includes("\\") || /[\x00-\x1f\x7f]/.test(trimmed)) return "/";

  try {
    const parsed = new URL(trimmed, "https://semeia.local");
    if (
      parsed.origin !== "https://semeia.local" ||
      parsed.username ||
      parsed.password ||
      !parsed.pathname.startsWith("/") ||
      parsed.pathname.startsWith("//")
    ) {
      return "/";
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/";
  }
}
