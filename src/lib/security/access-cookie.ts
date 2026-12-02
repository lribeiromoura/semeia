export const ACCESS_CONTEXT_COOKIE_NAME = "semeia_access_ctx";
export const ACCESS_CONTEXT_TTL_SECONDS = 45;

const COOKIE_VERSION = 1;
const KEY_DERIVATION_DOMAIN = "semeia:access-ctx:v1:";

export interface AccessContextCookiePayload {
  v: 1;
  uid: string;
  em: string;
  th: string;
  st: "approved";
  adm: boolean;
  exp: number;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function getRawSigningSecret(): string | null {
  const dedicated = process.env.ACCESS_COOKIE_SECRET?.trim();
  if (dedicated) return dedicated;

  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (serviceRole) return serviceRole;

  return null;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  const keyMaterial = textEncoder.encode(`${KEY_DERIVATION_DOMAIN}${secret}`);
  return crypto.subtle.importKey(
    "raw",
    keyMaterial,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(input: string): Uint8Array | null {
  if (!input || !/^[A-Za-z0-9_-]+$/.test(input)) {
    return null;
  }
  const padded = input
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(input.length / 4) * 4, "=");
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

/**
 * Computes a compact 128-bit SHA-256 fingerprint of a Supabase access token
 * so the short-lived HMAC cookie is cryptographically bound to one exact verified JWT.
 */
export async function hashAccessToken(accessToken: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    textEncoder.encode(accessToken)
  );
  return toBase64Url(new Uint8Array(digest).slice(0, 16));
}

export async function createAccessContextCookieValue(params: {
  userId: string;
  email?: string;
  accessToken: string;
  isPlatformAdmin: boolean;
  nowSeconds?: number;
  ttlSeconds?: number;
}): Promise<string | null> {
  const secret = getRawSigningSecret();
  if (!secret || !params.userId || !params.accessToken) {
    return null;
  }

  const now = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  const clampedTtl = Math.max(
    1,
    Math.min(
      params.ttlSeconds ?? ACCESS_CONTEXT_TTL_SECONDS,
      ACCESS_CONTEXT_TTL_SECONDS
    )
  );

  const tokenHash = await hashAccessToken(params.accessToken);
  const payload: AccessContextCookiePayload = {
    v: COOKIE_VERSION,
    uid: params.userId,
    em: (params.email ?? "").trim().toLowerCase(),
    th: tokenHash,
    st: "approved",
    adm: Boolean(params.isPlatformAdmin),
    exp: now + clampedTtl,
  };

  const encodedPayload = toBase64Url(textEncoder.encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const sigBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    textEncoder.encode(encodedPayload)
  );
  const encodedSig = toBase64Url(new Uint8Array(sigBuffer));

  return `${encodedPayload}.${encodedSig}`;
}

async function verifyRawCookieSignatureAndStructure(
  rawCookieValue: string | undefined | null,
  nowSeconds?: number
): Promise<AccessContextCookiePayload | null> {
  if (!rawCookieValue) {
    return null;
  }

  const secret = getRawSigningSecret();
  if (!secret) {
    return null;
  }

  const parts = rawCookieValue.split(".");
  if (parts.length !== 2) {
    return null;
  }

  const [encodedPayload, encodedSig] = parts;
  const providedSig = fromBase64Url(encodedSig);
  const payloadBytes = fromBase64Url(encodedPayload);
  if (!providedSig || !payloadBytes) {
    return null;
  }

  try {
    const key = await importHmacKey(secret);
    const expectedSigBuffer = await crypto.subtle.sign(
      "HMAC",
      key,
      textEncoder.encode(encodedPayload)
    );
    const expectedSig = new Uint8Array(expectedSigBuffer);

    if (!timingSafeEqualBytes(providedSig, expectedSig)) {
      return null;
    }

    const parsed: unknown = JSON.parse(textDecoder.decode(payloadBytes));
    if (!parsed || typeof parsed !== "object") {
      return null;
    }

    const candidate = parsed as Partial<AccessContextCookiePayload>;
    const now = nowSeconds ?? Math.floor(Date.now() / 1000);

    if (
      candidate.v !== COOKIE_VERSION ||
      candidate.st !== "approved" ||
      typeof candidate.uid !== "string" ||
      !candidate.uid ||
      typeof candidate.em !== "string" ||
      typeof candidate.th !== "string" ||
      !candidate.th ||
      typeof candidate.adm !== "boolean" ||
      typeof candidate.exp !== "number" ||
      !Number.isFinite(candidate.exp) ||
      candidate.exp <= now ||
      candidate.exp > now + ACCESS_CONTEXT_TTL_SECONDS + 5
    ) {
      return null;
    }

    return {
      v: COOKIE_VERSION,
      uid: candidate.uid,
      em: candidate.em,
      th: candidate.th,
      st: "approved",
      adm: candidate.adm,
      exp: candidate.exp,
    };
  } catch {
    return null;
  }
}

/**
 * Verifies the HMAC cookie AND confirms its SHA-256 token hash matches the
 * exact Supabase access_token currently presented by the browser.
 */
export async function verifyAccessContextCookieByToken(
  rawCookieValue: string | undefined | null,
  accessToken: string | undefined | null,
  nowSeconds?: number
): Promise<AccessContextCookiePayload | null> {
  if (!accessToken) {
    return null;
  }

  const payload = await verifyRawCookieSignatureAndStructure(
    rawCookieValue,
    nowSeconds
  );
  if (!payload) {
    return null;
  }

  const expectedHash = await hashAccessToken(accessToken);
  if (
    !timingSafeEqualBytes(
      textEncoder.encode(payload.th),
      textEncoder.encode(expectedHash)
    )
  ) {
    return null;
  }

  return payload;
}

export async function verifyAccessContextCookieValue(
  rawCookieValue: string | undefined | null,
  expectedUserId: string,
  expectedAccessToken: string,
  nowSeconds?: number
): Promise<AccessContextCookiePayload | null> {
  if (!expectedUserId) {
    return null;
  }
  const verified = await verifyAccessContextCookieByToken(
    rawCookieValue,
    expectedAccessToken,
    nowSeconds
  );
  if (!verified || verified.uid !== expectedUserId) {
    return null;
  }
  return verified;
}

export function getAccessContextCookieOptions(
  maxAge: number = ACCESS_CONTEXT_TTL_SECONDS
) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}

export function getExpiredAccessContextCookieOptions() {
  return getAccessContextCookieOptions(0);
}
