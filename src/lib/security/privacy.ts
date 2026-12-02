export const CURRENT_PRIVACY_POLICY_VERSION = "2026-12-01";
export const PRIVACY_POLICY_LAST_UPDATED_PT = "01 de dezembro de 2026";
export const STALE_PENDING_DAYS = 30;

export function getPrivacyContactEmail(): string {
  const configured = process.env.NEXT_PUBLIC_PRIVACY_CONTACT_EMAIL?.trim();
  return configured && configured.includes("@")
    ? configured
    : "contato-privacidade@semeia.app";
}

export function isPasswordRecoveryEnabled(): boolean {
  return process.env.NEXT_PUBLIC_PASSWORD_RECOVERY_ENABLED === "true";
}
