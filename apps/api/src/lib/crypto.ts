import crypto from 'node:crypto';

/**
 * Normalizes an IP address before hashing (SEC-043).
 * - Strips leading/trailing whitespace
 * - Converts IPv6 hex to lowercase
 * - Strips IPv4-mapped IPv6 prefix (::ffff:x.x.x.x -> x.x.x.x)
 */
export function normalizeIp(rawIp: string): string {
  let ip = rawIp.trim().toLowerCase();
  if (ip.startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  return ip;
}

/**
 * Computes salted HMAC-SHA256 of a normalized IP address (SEC-043).
 * Never stores raw IP. Requires salt of at least 32 characters.
 */
export function hashIp(ip: string, salt: string): string {
  if (!salt || salt.length < 32) {
    throw new Error('IP_HASH_SALT must be at least 32 characters');
  }
  const normalized = normalizeIp(ip);
  return crypto.createHmac('sha256', salt).update(normalized).digest('hex');
}

/**
 * Encrypts a string using AES-256-GCM authenticated encryption.
 * - Key version prefix: `v1:`
 * - Binds ciphertext to context (e.g. userId) via Additional Authenticated Data (AAD)
 * - Format: `v1:<iv_hex>:<authTag_hex>:<ciphertext_hex>`
 */
export function encryptAes256Gcm(
  plaintext: string,
  keyBase64: string,
  additionalAuthenticatedData: string,
): string {
  const key = Buffer.from(keyBase64, 'base64');
  if (key.length !== 32) {
    throw new Error('MFA encryption key must decode to exactly 32 bytes');
  }

  // 12-byte IV standard for AES-GCM
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

  // Bind AAD (e.g. userId)
  cipher.setAAD(Buffer.from(additionalAuthenticatedData, 'utf8'));

  const ciphertext = Buffer.concat([
    cipher.update(Buffer.from(plaintext, 'utf8')),
    cipher.final(),
  ]);

  const authTag = cipher.getAuthTag();

  return `v1:${iv.toString('hex')}:${authTag.toString('hex')}:${ciphertext.toString('hex')}`;
}

/**
 * Decrypts an AES-256-GCM encrypted string, validating key version and AAD.
 * Throws on tampering, AAD mismatch, wrong key, or format errors.
 */
export function decryptAes256Gcm(
  formattedCiphertext: string,
  keyBase64: string,
  additionalAuthenticatedData: string,
): string {
  const key = Buffer.from(keyBase64, 'base64');
  if (key.length !== 32) {
    throw new Error('MFA encryption key must decode to exactly 32 bytes');
  }

  if (!formattedCiphertext.startsWith('v1:')) {
    throw new Error('Unsupported encryption key version or invalid format');
  }

  const parts = formattedCiphertext.split(':');
  if (parts.length !== 4) {
    throw new Error('Invalid encrypted payload format');
  }

  const [, ivHex, tagHex, ciphertextHex] = parts;
  if (!ivHex || !tagHex || !ciphertextHex) {
    throw new Error('Invalid encrypted payload segments');
  }

  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(tagHex, 'hex');
  const ciphertext = Buffer.from(ciphertextHex, 'hex');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  decipher.setAAD(Buffer.from(additionalAuthenticatedData, 'utf8'));

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

/**
 * Timing-safe string comparison helper.
 * Uses SHA-256 digest comparison to equalize timing and buffer length,
 * completely avoiding timing side-channels and Buffer length leak exceptions.
 */
export function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');

  const hashA = crypto.createHash('sha256').update(bufA).digest();
  const hashB = crypto.createHash('sha256').update(bufB).digest();

  const hashesMatch = crypto.timingSafeEqual(hashA, hashB);
  return hashesMatch && bufA.length === bufB.length;
}

/**
 * Timing-safe buffer comparison helper.
 */
export function timingSafeEqualBuffers(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length) {
    // Perform dummy timing-safe comparison on equal-sized buffer to prevent timing leak
    const dummy = Buffer.alloc(a.length);
    crypto.timingSafeEqual(a, dummy);
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}
