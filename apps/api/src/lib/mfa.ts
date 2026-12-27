import crypto from 'node:crypto';
import { generateSecret, generateURI, verifySync } from 'otplib';
import { normalizeRecoveryCode } from '@site/shared';

export const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/**
 * Generates a random Base32 TOTP secret.
 */
export function generateTotpSecret(): string {
  return generateSecret();
}

/**
 * Generates an otpauth:// URI for QR code presentation.
 */
export function generateOtpauthUri(secret: string, email: string, issuer = 'Services'): string {
  return generateURI({ secret, label: email, issuer });
}

/**
 * Verifies a 6-digit TOTP code against a secret with +/- 30s tolerance.
 * Returns valid status and the RFC 6238 timeStep number.
 */
export function verifyTotp(
  secret: string,
  token: string,
): { valid: boolean; timeStep?: number } {
  try {
    const result = verifySync({ secret, token: token.trim(), epochTolerance: 30 });
    if (result.valid) {
      const step =
        (result as unknown as { timeStep?: number }).timeStep ??
        Math.floor(((result as unknown as { epoch?: number }).epoch ?? Date.now() / 1000) / 30);
      return { valid: true, timeStep: step };
    }
    return { valid: false };
  } catch {
    return { valid: false };
  }
}

/**
 * Generates a single 16-character Crockford Base32 recovery code (80 bits entropy).
 * Formatted as XXXX-XXXX-XXXX-XXXX.
 */
export function generateSingleRecoveryCode(): { raw: string; formatted: string } {
  const bytes = crypto.randomBytes(10); // 80 bits
  let bitVal = 0n;
  for (let i = 0; i < 10; i++) {
    bitVal = (bitVal << 8n) | BigInt(bytes[i] ?? 0);
  }
  let raw = '';
  for (let i = 15; i >= 0; i--) {
    const shift = BigInt(i * 5);
    const index = Number((bitVal >> shift) & 0x1fn);
    raw += CROCKFORD_ALPHABET[index];
  }
  const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}`;
  return { raw, formatted };
}

/**
 * Generates 10 one-time recovery codes (SEC-003).
 */
export function generateRecoveryCodes(count = 10): { raw: string; formatted: string }[] {
  const codes: { raw: string; formatted: string }[] = [];
  for (let i = 0; i < count; i++) {
    codes.push(generateSingleRecoveryCode());
  }
  return codes;
}

/**
 * Normalizes a recovery code and hashes it using HMAC-SHA256 with RECOVERY_CODE_HMAC_KEY.
 * SEC-003: Crockford Base32 chars normalized before HMAC.
 */
export function hashRecoveryCode(rawCode: string, hmacKeyBase64: string): string {
  const key = Buffer.from(hmacKeyBase64, 'base64');
  if (key.length !== 32) {
    throw new Error('RECOVERY_CODE_HMAC_KEY must decode to exactly 32 bytes');
  }
  const normalized = normalizeRecoveryCode(rawCode);
  return crypto.createHmac('sha256', key).update(normalized).digest('hex');
}
