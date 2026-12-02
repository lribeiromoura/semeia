import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ACCESS_CONTEXT_TTL_SECONDS,
  createAccessContextCookieValue,
  hashAccessToken,
  verifyAccessContextCookieByToken,
  verifyAccessContextCookieValue,
} from "@/lib/security/access-cookie";

describe("access-cookie HMAC signing & token-bound verification", () => {
  const originalAccessSecret = process.env.ACCESS_COOKIE_SECRET;
  const originalServiceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const sampleToken = "header.payload.signature-token-a";
  const otherToken = "header.payload.signature-token-b";

  beforeEach(() => {
    process.env.ACCESS_COOKIE_SECRET =
      "test-secret-for-semeia-unit-suite-32bytes!";
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });

  afterEach(() => {
    if (originalAccessSecret === undefined) {
      delete process.env.ACCESS_COOKIE_SECRET;
    } else {
      process.env.ACCESS_COOKIE_SECRET = originalAccessSecret;
    }
    if (originalServiceRole === undefined) {
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    } else {
      process.env.SUPABASE_SERVICE_ROLE_KEY = originalServiceRole;
    }
  });

  it("signs and verifies a valid approved cookie bound to access_token within 45s", async () => {
    const now = 1_700_000_000;
    const userId = "11111111-1111-4111-8111-111111111111";

    const cookie = await createAccessContextCookieValue({
      userId,
      email: "Admin@Example.com ",
      accessToken: sampleToken,
      isPlatformAdmin: true,
      nowSeconds: now,
    });

    expect(cookie).toBeTruthy();
    const verified = await verifyAccessContextCookieValue(
      cookie,
      userId,
      sampleToken,
      now + 30
    );

    expect(verified).toEqual({
      v: 1,
      uid: userId,
      em: "admin@example.com",
      th: await hashAccessToken(sampleToken),
      st: "approved",
      adm: true,
      exp: now + ACCESS_CONTEXT_TTL_SECONDS,
    });
  });

  it("clamps requested TTL strictly to <= 45 seconds", async () => {
    const now = 1_700_000_000;
    const userId = "11111111-1111-4111-8111-111111111111";

    const cookie = await createAccessContextCookieValue({
      userId,
      email: "user@example.com",
      accessToken: sampleToken,
      isPlatformAdmin: false,
      nowSeconds: now,
      ttlSeconds: 3600,
    });

    const verified = await verifyAccessContextCookieByToken(
      cookie,
      sampleToken,
      now + 10
    );
    expect(verified?.exp).toBe(now + ACCESS_CONTEXT_TTL_SECONDS);

    const expired = await verifyAccessContextCookieByToken(
      cookie,
      sampleToken,
      now + ACCESS_CONTEXT_TTL_SECONDS
    );
    expect(expired).toBeNull();
  });

  it("rejects cookies presented with a different access_token or userId", async () => {
    const now = 1_700_000_000;
    const userId = "11111111-1111-4111-8111-111111111111";
    const cookie = await createAccessContextCookieValue({
      userId,
      email: "user@example.com",
      accessToken: sampleToken,
      isPlatformAdmin: false,
      nowSeconds: now,
    });

    // Different access token -> rejected immediately
    expect(
      await verifyAccessContextCookieByToken(cookie, otherToken, now + 5)
    ).toBeNull();

    // Different userId -> rejected immediately
    expect(
      await verifyAccessContextCookieValue(
        cookie,
        "22222222-2222-4222-8222-222222222222",
        sampleToken,
        now + 5
      )
    ).toBeNull();
  });

  it("rejects tampered payloads and forged signatures", async () => {
    const now = 1_700_000_000;
    const userId = "11111111-1111-4111-8111-111111111111";
    const cookie = await createAccessContextCookieValue({
      userId,
      email: "user@example.com",
      accessToken: sampleToken,
      isPlatformAdmin: false,
      nowSeconds: now,
    });
    expect(cookie).toBeTruthy();

    const [, sig] = cookie!.split(".");
    const tamperedPayload = Buffer.from(
      JSON.stringify({
        v: 1,
        uid: userId,
        em: "user@example.com",
        th: await hashAccessToken(sampleToken),
        st: "approved",
        adm: true, // tampered admin escalation
        exp: now + 45,
      })
    ).toString("base64url");

    const verified = await verifyAccessContextCookieByToken(
      `${tamperedPayload}.${sig}`,
      sampleToken,
      now + 5
    );
    expect(verified).toBeNull();
  });

  it("rejects validly signed payloads whose status is not approved", async () => {
    const now = 1_700_000_000;
    const userId = "11111111-1111-4111-8111-111111111111";
    const secret = process.env.ACCESS_COOKIE_SECRET!;
    const encodedPayload = Buffer.from(
      JSON.stringify({
        v: 1,
        uid: userId,
        em: "blocked@example.com",
        th: await hashAccessToken(sampleToken),
        st: "blocked",
        adm: false,
        exp: now + 30,
      })
    ).toString("base64url");

    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(`semeia:access-ctx:v1:${secret}`),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const sigBuf = await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(encodedPayload)
    );
    const encodedSig = Buffer.from(sigBuf).toString("base64url");

    const verified = await verifyAccessContextCookieByToken(
      `${encodedPayload}.${encodedSig}`,
      sampleToken,
      now + 5
    );
    expect(verified).toBeNull();
  });

  it("fails closed when no server signing secret is configured", async () => {
    delete process.env.ACCESS_COOKIE_SECRET;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    const cookie = await createAccessContextCookieValue({
      userId: "11111111-1111-4111-8111-111111111111",
      email: "user@example.com",
      accessToken: sampleToken,
      isPlatformAdmin: false,
    });
    expect(cookie).toBeNull();

    const verified = await verifyAccessContextCookieByToken(
      "abc.def",
      sampleToken
    );
    expect(verified).toBeNull();
  });
});
