import { describe, it, expect } from 'vitest';
import {
  normalizeIp,
  hashIp,
  encryptAes256Gcm,
  decryptAes256Gcm,
  timingSafeEqualStrings,
  timingSafeEqualBuffers,
} from '../lib/crypto.js';

describe('Milestone M3 — Cryptographic Primitives (SEC-004, SEC-043)', () => {
  const validKey = Buffer.from('01234567890123456789012345678901').toString('base64');
  const validSalt = 'super-secure-salt-that-is-strictly-at-least-32-chars-long';

  describe('IP Normalization and Hashing (SEC-043)', () => {
    it('normalizes IPv4-mapped IPv6 addresses by stripping ::ffff: prefix', () => {
      expect(normalizeIp('::ffff:192.0.2.1')).toBe('192.0.2.1');
      expect(normalizeIp('::FFFF:203.0.113.195')).toBe('203.0.113.195');
    });

    it('normalizes IPv6 addresses to lowercase and trims whitespace', () => {
      expect(normalizeIp('  2001:DB8:85A3::8A2E:370:7334  ')).toBe('2001:db8:85a3::8a2e:370:7334');
    });

    it('computes consistent salted HMAC-SHA256 for identical addresses', () => {
      const hash1 = hashIp('::ffff:192.0.2.1', validSalt);
      const hash2 = hashIp('192.0.2.1', validSalt);
      expect(hash1).toBe(hash2);
      expect(hash1).toMatch(/^[a-f0-9]{64}$/);
    });

    it('rejects salt shorter than 32 characters', () => {
      expect(() => hashIp('192.0.2.1', 'short-salt')).toThrow(
        /IP_HASH_SALT must be at least 32 characters/,
      );
    });
  });

  describe('AES-256-GCM Authenticated Encryption with AAD (SEC-004)', () => {
    const userId = '654321098765432109876543';
    const secret = 'JBSWY3DPEHPK3PXP'; // base32 TOTP secret

    it('encrypts plaintext with v1: prefix and decrypts successfully with matching AAD', () => {
      const encrypted = encryptAes256Gcm(secret, validKey, userId);
      expect(encrypted.startsWith('v1:')).toBe(true);

      const decrypted = decryptAes256Gcm(encrypted, validKey, userId);
      expect(decrypted).toBe(secret);
    });

    it('fails decryption when Additional Authenticated Data (AAD) mismatches', () => {
      const encrypted = encryptAes256Gcm(secret, validKey, userId);
      const differentUserId = '111111111111111111111111';

      expect(() => decryptAes256Gcm(encrypted, validKey, differentUserId)).toThrow();
    });

    it('fails decryption when ciphertext is tampered with', () => {
      const encrypted = encryptAes256Gcm(secret, validKey, userId);
      const parts = encrypted.split(':');
      // Flip a bit in the ciphertext hex
      const tamperedCiphertext = parts[3]!.slice(0, -1) + (parts[3]!.endsWith('a') ? 'b' : 'a');
      const tamperedPayload = `${parts[0]}:${parts[1]}:${parts[2]}:${tamperedCiphertext}`;

      expect(() => decryptAes256Gcm(tamperedPayload, validKey, userId)).toThrow();
    });

    it('fails decryption when auth tag is tampered with', () => {
      const encrypted = encryptAes256Gcm(secret, validKey, userId);
      const parts = encrypted.split(':');
      // Flip a bit in the auth tag hex
      const tamperedTag = parts[2]!.slice(0, -1) + (parts[2]!.endsWith('0') ? '1' : '0');
      const tamperedPayload = `${parts[0]}:${parts[1]}:${tamperedTag}:${parts[3]}`;

      expect(() => decryptAes256Gcm(tamperedPayload, validKey, userId)).toThrow();
    });

    it('fails decryption when wrong key is provided', () => {
      const encrypted = encryptAes256Gcm(secret, validKey, userId);
      const differentKey = Buffer.from('99999999999999999999999999999999').toString('base64');

      expect(() => decryptAes256Gcm(encrypted, differentKey, userId)).toThrow();
    });

    it('rejects payload with invalid or missing version prefix', () => {
      const invalidVersion = 'v2:iv:tag:data';
      expect(() => decryptAes256Gcm(invalidVersion, validKey, userId)).toThrow(
        /Unsupported encryption key version/,
      );
    });
  });

  describe('timingSafeEqual helpers', () => {
    it('returns true for matching strings and false for differing strings', () => {
      expect(timingSafeEqualStrings('exact-secret-123', 'exact-secret-123')).toBe(true);
      expect(timingSafeEqualStrings('exact-secret-123', 'exact-secret-456')).toBe(false);
      expect(timingSafeEqualStrings('exact-secret-123', 'short')).toBe(false);
      expect(timingSafeEqualStrings('', '')).toBe(true);
    });

    it('returns true for matching buffers and false for differing buffers', () => {
      const buf1 = Buffer.from('matching-content');
      const buf2 = Buffer.from('matching-content');
      const buf3 = Buffer.from('different-content');
      const buf4 = Buffer.from('short');

      expect(timingSafeEqualBuffers(buf1, buf2)).toBe(true);
      expect(timingSafeEqualBuffers(buf1, buf3)).toBe(false);
      expect(timingSafeEqualBuffers(buf1, buf4)).toBe(false);
    });
  });
});
