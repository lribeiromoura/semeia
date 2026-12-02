import { describe, expect, it } from "vitest";
import {
  changePasswordSchema,
  createReadingSchema,
  deduplicateChapters,
  extractInviteCodeFromPath,
  isOwnedAvatarPath,
  isOwnedCheckinPhotoPath,
  isValidUuid,
  sanitizeNextPath,
  signupSchema,
  updateCheckinSameDaySchema,
} from "@/lib/domain/validators";

const CHALLENGE_UUID = "11111111-1111-4111-8111-111111111111";
const USER_UUID = "22222222-2222-4222-8222-222222222222";
const OTHER_UUID = "33333333-3333-4333-8333-333333333333";

describe("Security Validators — Open Redirect (sanitizeNextPath)", () => {
  it("allows legitimate internal relative paths with query params", () => {
    expect(sanitizeNextPath("/invite/ABCD1234")).toBe("/invite/ABCD1234");
    expect(sanitizeNextPath("/desafios/novo?step=2")).toBe(
      "/desafios/novo?step=2"
    );
    expect(sanitizeNextPath("/biblia/43/3#v16")).toBe("/biblia/43/3#v16");
  });

  it("blocks protocol-relative, backslash, scheme, and control-char open redirects", () => {
    expect(sanitizeNextPath("//evil.com")).toBe("/");
    expect(sanitizeNextPath("/\\evil.com")).toBe("/");
    expect(sanitizeNextPath("/%5cevil.com/..\\test")).toBe("/");
    expect(sanitizeNextPath("https://evil.com")).toBe("/");
    expect(sanitizeNextPath("javascript:alert(1)")).toBe("/");
    expect(sanitizeNextPath("/invite/ABC\r\nSet-Cookie:x=1")).toBe("/");
    expect(sanitizeNextPath(null)).toBe("/");
    expect(sanitizeNextPath("")).toBe("/");
  });
});

describe("Security Validators — Reading Deduplication & Caps", () => {
  it("deduplicates identical chapters inside a single reading submission", () => {
    const repeated = Array.from({ length: 10 }, () => ({ book: 43, chapter: 3 }));
    const parsed = createReadingSchema.parse({
      chapters: repeated,
      translationCode: "NVT",
      source: "in_app",
      targetChallenges: [],
    });
    expect(parsed.chapters).toHaveLength(1);
    expect(parsed.chapters[0]).toEqual({ book: 43, chapter: 3 });
  });

  it("rejects more than 30 unique chapters in one submission", () => {
    const thirtyOne = Array.from({ length: 31 }, (_, i) => ({
      book: 19, // Psalms
      chapter: i + 1,
    }));
    const result = createReadingSchema.safeParse({
      chapters: thirtyOne,
      translationCode: "NVT",
      source: "physical",
      targetChallenges: [],
    });
    expect(result.success).toBe(false);
  });

  it("rejects more than 20 target challenges in one submission", () => {
    const targets = Array.from({ length: 21 }, () => ({
      challengeId: CHALLENGE_UUID,
    }));
    const result = createReadingSchema.safeParse({
      chapters: [{ book: 43, chapter: 3 }],
      translationCode: "NVT",
      source: "in_app",
      targetChallenges: targets,
    });
    expect(result.success).toBe(false);
  });

  it("deduplicateChapters preserves insertion order", () => {
    const out = deduplicateChapters([
      { book: 43, chapter: 3 },
      { book: 43, chapter: 4 },
      { book: 43, chapter: 3 },
    ]);
    expect(out).toEqual([
      { book: 43, chapter: 3 },
      { book: 43, chapter: 4 },
    ]);
  });
});

describe("Security Validators — Path Ownership & UUIDs", () => {
  it("validates strict UUIDs and rejects malformed 36-char strings", () => {
    expect(isValidUuid(CHALLENGE_UUID)).toBe(true);
    expect(isValidUuid("------------------------------------")).toBe(false);
    expect(isValidUuid("not-a-uuid")).toBe(false);
  });

  it("verifies check-in photoPath belongs strictly to challengeId/userId", () => {
    expect(
      isOwnedCheckinPhotoPath(
        `${CHALLENGE_UUID}/${USER_UUID}/abc123.webp`,
        CHALLENGE_UUID,
        USER_UUID
      )
    ).toBe(true);

    expect(
      isOwnedCheckinPhotoPath(
        `${OTHER_UUID}/${USER_UUID}/abc123.webp`,
        CHALLENGE_UUID,
        USER_UUID
      )
    ).toBe(false);

    expect(
      isOwnedCheckinPhotoPath(
        `${CHALLENGE_UUID}/${OTHER_UUID}/abc123.webp`,
        CHALLENGE_UUID,
        USER_UUID
      )
    ).toBe(false);

    expect(
      isOwnedCheckinPhotoPath(
        `${CHALLENGE_UUID}/${USER_UUID}/../secret.webp`,
        CHALLENGE_UUID,
        USER_UUID
      )
    ).toBe(false);
  });

  it("verifies avatar_path belongs strictly to userId", () => {
    expect(isOwnedAvatarPath(`${USER_UUID}/avatar.webp`, USER_UUID)).toBe(true);
    expect(isOwnedAvatarPath(`${OTHER_UUID}/avatar.webp`, USER_UUID)).toBe(false);
    expect(isOwnedAvatarPath(`${USER_UUID}/../avatar.webp`, USER_UUID)).toBe(false);
  });
});

describe("Security Validators — Auth, LGPD Consent & Same-Day Check-in Patch", () => {
  it("enforces minimum 8-char password and explicit LGPD consent on signup", () => {
    expect(
      signupSchema.safeParse({
        displayName: "Ana",
        email: "ana@exemplo.com",
        password: "short",
        acceptPrivacy: true,
      }).success
    ).toBe(false);

    expect(
      signupSchema.safeParse({
        displayName: "Ana",
        email: "ana@exemplo.com",
        password: "strongpassword123",
        acceptPrivacy: false,
      }).success
    ).toBe(false);

    expect(
      signupSchema.safeParse({
        displayName: "Ana Silva",
        email: "ANA@Exemplo.com",
        password: "strongpassword123",
        acceptPrivacy: true,
        inviteCode: "ab12cd34",
      }).success
    ).toBe(true);

    expect(extractInviteCodeFromPath("/invite/ab12cd34")).toBe("AB12CD34");
    expect(extractInviteCodeFromPath("/invite/AB12CD34?ref=wa")).toBe("AB12CD34");
    expect(extractInviteCodeFromPath("//evil.com/invite/AB12CD34")).toBeNull();
    expect(extractInviteCodeFromPath("/desafios")).toBeNull();
  });

  it("requires new password to differ from current password and be >= 8 chars", () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "password123",
        newPassword: "password123",
      }).success
    ).toBe(false);

    expect(
      changePasswordSchema.safeParse({
        currentPassword: "password123",
        newPassword: "newpassword456",
      }).success
    ).toBe(true);
  });

  it("validates same-day check-in patch reflection and verse bounds", () => {
    expect(
      updateCheckinSameDaySchema.safeParse({
        reflection: "Texto edificante hoje.",
        highlightedVerseRef: "João 3:16",
        highlightedVerseText: "Porque Deus amou o mundo...",
      }).success
    ).toBe(true);

    expect(
      updateCheckinSameDaySchema.safeParse({
        reflection: "a".repeat(501),
      }).success
    ).toBe(false);
  });
});
