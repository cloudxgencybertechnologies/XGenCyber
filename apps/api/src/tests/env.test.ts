import { describe, it, expect } from 'vitest';
import { EnvSchema, validateEnv, formatEnvErrors } from '../config/env.js';
import { mockTestEnv } from './testEnv.js';

describe('Milestone M2 — Environment Validation (SEC-060, SEC-061)', () => {
  it('validates a complete, valid development/test environment', () => {
    const parsed = EnvSchema.safeParse(mockTestEnv);
    expect(parsed.success).toBe(true);
  });

  it('rejects missing required environment variables', () => {
    const invalidEnv = { ...mockTestEnv, MONGODB_URI: '' };
    const parsed = EnvSchema.safeParse(invalidEnv);
    expect(parsed.success).toBe(false);
  });

  it('enforces SESSION_SECRET minimum length of 32 characters', () => {
    const shortSecret = { ...mockTestEnv, SESSION_SECRET: 'short_secret_under_32_chars' };
    const parsed = EnvSchema.safeParse(shortSecret);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0]?.path).toContain('SESSION_SECRET');
    }
  });

  it('enforces MFA_ENCRYPTION_KEY must decode to exactly 32 bytes from base64', () => {
    // 16 bytes base64
    const shortKey = {
      ...mockTestEnv,
      MFA_ENCRYPTION_KEY: Buffer.from('1234567890123456').toString('base64'),
    };
    expect(EnvSchema.safeParse(shortKey).success).toBe(false);

    // Exact 32 bytes base64
    const valid32ByteKey = {
      ...mockTestEnv,
      MFA_ENCRYPTION_KEY: Buffer.from('12345678901234567890123456789012').toString('base64'),
    };
    expect(EnvSchema.safeParse(valid32ByteKey).success).toBe(true);
  });

  it('enforces RECOVERY_CODE_HMAC_KEY must decode to exactly 32 bytes from base64', () => {
    const shortKey = {
      ...mockTestEnv,
      RECOVERY_CODE_HMAC_KEY: Buffer.from('1234567890123456').toString('base64'),
    };
    expect(EnvSchema.safeParse(shortKey).success).toBe(false);

    const validKey = {
      ...mockTestEnv,
      RECOVERY_CODE_HMAC_KEY: Buffer.from('12345678901234567890123456789012').toString('base64'),
    };
    expect(EnvSchema.safeParse(validKey).success).toBe(true);
  });

  it('enforces THROTTLE_SALT must be at least 32 characters', () => {
    const shortSalt = {
      ...mockTestEnv,
      THROTTLE_SALT: 'too-short-salt',
    };
    expect(EnvSchema.safeParse(shortSalt).success).toBe(false);

    const validSalt = {
      ...mockTestEnv,
      THROTTLE_SALT: 'a'.repeat(32),
    };
    expect(EnvSchema.safeParse(validSalt).success).toBe(true);
  });

  it('rejects origins with trailing slashes or path segments', () => {
    expect(
      EnvSchema.safeParse({ ...mockTestEnv, WEB_ORIGIN: 'http://localhost:3000/' }).success,
    ).toBe(false);
    expect(
      EnvSchema.safeParse({ ...mockTestEnv, WEB_ORIGIN: 'http://localhost:3000/app' }).success,
    ).toBe(false);
    expect(
      EnvSchema.safeParse({ ...mockTestEnv, ADMIN_ORIGIN: 'http://localhost:5173/' }).success,
    ).toBe(false);
  });

  it('enforces HTTPS origins in production mode', () => {
    const prodHttp = {
      ...mockTestEnv,
      NODE_ENV: 'production' as const,
      WEB_ORIGIN: 'http://www.site.com',
      ADMIN_ORIGIN: 'https://admin.site.com',
    };
    expect(EnvSchema.safeParse(prodHttp).success).toBe(false);

    const prodHttps = {
      ...mockTestEnv,
      NODE_ENV: 'production' as const,
      WEB_ORIGIN: 'https://www.site.com',
      ADMIN_ORIGIN: 'https://admin.site.com',
      SESSION_SECRET: '32-character-prod-secret-must-be-random-here',
      REVALIDATE_SECRET: '32-character-prod-revalidate-secret-here',
      IP_HASH_SALT: '32-character-prod-ip-salt-secret-value-here',
      TURNSTILE_SECRET_KEY: '0x4AAAAAAAPROD_SECRET_KEY_HERE_12345',
      EMAIL_TRANSPORT: 'resend' as const,
      EMAIL_PROVIDER_API_KEY: 'resend_prod_key',
      PRIVACY_POLICY_VERSION: '2026.03.v1',
      LEAD_RETENTION_MONTHS: 24,
    };
    expect(EnvSchema.safeParse(prodHttps).success).toBe(true);
  });

  it('rejects placeholder secret values in production mode', () => {
    const prodPlaceholder = {
      ...mockTestEnv,
      NODE_ENV: 'production' as const,
      WEB_ORIGIN: 'https://www.site.com',
      ADMIN_ORIGIN: 'https://admin.site.com',
      SESSION_SECRET: 'change-me-later-this-is-a-placeholder-secret-32-chars',
      LEAD_RETENTION_MONTHS: 24,
    };
    const parsed = EnvSchema.safeParse(prodPlaceholder);
    expect(parsed.success).toBe(false);
  });

  it('accepts random secrets containing "todo" or "dummy" as substrings in production mode', () => {
    const prodValidWithSubstrings = {
      ...mockTestEnv,
      NODE_ENV: 'production' as const,
      WEB_ORIGIN: 'https://www.site.com',
      ADMIN_ORIGIN: 'https://admin.site.com',
      SESSION_SECRET: 'random987dummy123secret456todo789string',
      REVALIDATE_SECRET: 'prod_revalidate_random_secret_with_dummy_inside',
      IP_HASH_SALT: 'prod_ip_salt_random_secret_with_todo_inside',
      TURNSTILE_SECRET_KEY: '0x4AAAAAAAPROD_SECRET_KEY_HERE_12345',
      EMAIL_TRANSPORT: 'resend' as const,
      EMAIL_PROVIDER_API_KEY: 'resend_prod_key',
      PRIVACY_POLICY_VERSION: '2026.03.v1',
      LEAD_RETENTION_MONTHS: 24,
    };
    const parsed = EnvSchema.safeParse(prodValidWithSubstrings);
    expect(parsed.success).toBe(true);
  });

  it('enforces IP_HASH_SALT minimum length of 32 characters (SEC-043)', () => {
    const shortSalt = { ...mockTestEnv, IP_HASH_SALT: 'short_salt_only_20_chars' };
    const parsed = EnvSchema.safeParse(shortSalt);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0]?.path).toContain('IP_HASH_SALT');
    }
  });

  it('enforces LEAD_RETENTION_MONTHS required in production with no default, but defaults in dev/test', () => {
    // Missing in production -> fails
    const prodMissingRetention = {
      ...mockTestEnv,
      NODE_ENV: 'production' as const,
      WEB_ORIGIN: 'https://www.site.com',
      ADMIN_ORIGIN: 'https://admin.site.com',
      SESSION_SECRET: '32-character-prod-secret-must-be-random-here',
      REVALIDATE_SECRET: '32-character-prod-revalidate-secret-here',
      IP_HASH_SALT: '32-character-prod-ip-salt-secret-value-here',
      TURNSTILE_SECRET_KEY: '0x4AAAAAAAPROD_SECRET_KEY_HERE_12345',
      EMAIL_TRANSPORT: 'resend' as const,
      EMAIL_PROVIDER_API_KEY: 'resend_prod_key',
      PRIVACY_POLICY_VERSION: '2026.03.v1',
      LEAD_RETENTION_MONTHS: undefined,
    };
    const parsedProd = EnvSchema.safeParse(prodMissingRetention);
    expect(parsedProd.success).toBe(false);
    if (!parsedProd.success) {
      expect(parsedProd.error.issues[0]?.path).toContain('LEAD_RETENTION_MONTHS');
    }

    // Missing in dev/test -> defaults to 24
    const devMissingRetention = {
      ...mockTestEnv,
      NODE_ENV: 'development' as const,
      LEAD_RETENTION_MONTHS: undefined,
    };
    const parsedDev = EnvSchema.safeParse(devMissingRetention);
    expect(parsedDev.success).toBe(true);
    if (parsedDev.success) {
      expect(parsedDev.data.LEAD_RETENTION_MONTHS).toBe(24);
    }
  });

  it('formatEnvErrors formats variable names and rules only, NEVER received values', () => {
    const secretValue = 'super_secret_password_do_not_leak_123';
    const invalid = { ...mockTestEnv, SESSION_SECRET: 'short' };
    const parsed = EnvSchema.safeParse(invalid);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const formatted = formatEnvErrors(parsed.error);
      const joined = formatted.join(' ');
      expect(joined).toContain('SESSION_SECRET');
      expect(joined).not.toContain(secretValue);
      expect(joined).not.toContain('short');
    }
  });

  it('enforces SERVER_HEADERS_TIMEOUT must strictly exceed SERVER_KEEP_ALIVE_TIMEOUT per project convention (not stated in Node docs)', () => {
    // headersTimeout <= keepAliveTimeout must fail per project convention (not stated in Node docs)
    const invalidTimeouts = {
      ...mockTestEnv,
      SERVER_KEEP_ALIVE_TIMEOUT: 10000,
      SERVER_HEADERS_TIMEOUT: 5000, // 5000 <= 10000 -> invalid
    };
    const parsed = EnvSchema.safeParse(invalidTimeouts);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0]?.path).toContain('SERVER_HEADERS_TIMEOUT');
      expect(parsed.error.issues[0]?.message).toContain(
        'project convention (not stated in Node docs)',
      );
    }
  });

  it('validateEnv throws on invalid environment configuration', () => {
    expect(() => validateEnv({ ...mockTestEnv, SESSION_SECRET: 'too_short' })).toThrow(
      /Environment validation failed/,
    );
  });

  it('production mode defaults ARGON2 parameters to 65536 / 3 / 4 while testEnv uses lowest schema costs', () => {
    const prodRequiredOnly = {
      NODE_ENV: 'production' as const,
      MONGODB_URI: 'mongodb://127.0.0.1:27017/sitedb_prod',
      PORT: 4000,
      WEB_ORIGIN: 'https://www.site.com',
      ADMIN_ORIGIN: 'https://admin.site.com',
      SESSION_SECRET: '32-character-prod-secret-must-be-random-here',
      MFA_ENCRYPTION_KEY: Buffer.alloc(32).toString('base64'),
      RECOVERY_CODE_HMAC_KEY: Buffer.alloc(32).toString('base64'),
      THROTTLE_SALT: '32-character-prod-throttle-salt-value-here',
      TURNSTILE_SECRET_KEY: '0x4AAAAAAAPROD_SECRET_KEY_HERE_12345',
      EMAIL_TRANSPORT: 'resend' as const,
      EMAIL_PROVIDER_API_KEY: 'resend_prod_key',
      EMAIL_FROM: 'noreply@example.com',
      LEAD_NOTIFY_TO: 'leads@example.com',
      REVALIDATE_URL: 'https://www.site.com/api/revalidate',
      REVALIDATE_SECRET: '32-character-prod-revalidate-secret-here',
      IP_HASH_SALT: '32-character-prod-ip-salt-secret-value-here',
      PRIVACY_POLICY_VERSION: '2026.03.v1',
      LEAD_RETENTION_MONTHS: 24,
    };
    const parsedProd = validateEnv(prodRequiredOnly);
    expect(parsedProd.ARGON2_MEMORY_COST).toBe(65536);
    expect(parsedProd.ARGON2_TIME_COST).toBe(3);
    expect(parsedProd.ARGON2_PARALLELISM).toBe(4);

    expect(mockTestEnv.ARGON2_MEMORY_COST).toBe(8192);
    expect(mockTestEnv.ARGON2_TIME_COST).toBe(1);
    expect(mockTestEnv.ARGON2_PARALLELISM).toBe(1);
  });

  describe('Milestone M5 — Public & External Environment Rules (ITEM A2)', () => {
    it('defaults EMAIL_TRANSPORT to log and timeouts to 5000 in dev/test', () => {
      const parsed = EnvSchema.safeParse({ ...mockTestEnv, EMAIL_TRANSPORT: undefined });
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.EMAIL_TRANSPORT).toBe('log');
        expect(parsed.data.EMAIL_TIMEOUT_MS).toBe(5000);
        expect(parsed.data.TURNSTILE_TIMEOUT_MS).toBe(5000);
        expect(parsed.data.PRIVACY_POLICY_VERSION).toBe('dev-draft');
      }
      expect(mockTestEnv.EMAIL_TRANSPORT).toBe('memory');
    });

    it('enforces EMAIL_TRANSPORT is resend in production (rejects log and memory)', () => {
      const baseProd = {
        NODE_ENV: 'production' as const,
        MONGODB_URI: 'mongodb://127.0.0.1:27017/sitedb_prod',
        PORT: 4000,
        WEB_ORIGIN: 'https://www.site.com',
        ADMIN_ORIGIN: 'https://admin.site.com',
        SESSION_SECRET: '32-character-prod-secret-must-be-random-here',
        MFA_ENCRYPTION_KEY: Buffer.alloc(32).toString('base64'),
        RECOVERY_CODE_HMAC_KEY: Buffer.alloc(32).toString('base64'),
        THROTTLE_SALT: '32-character-prod-throttle-salt-value-here',
        TURNSTILE_SECRET_KEY: '0x4AAAAAAAPROD_REAL_SECRET_KEY_12345',
        EMAIL_PROVIDER_API_KEY: 'resend_prod_key',
        EMAIL_FROM: 'noreply@example.com',
        LEAD_NOTIFY_TO: 'leads@example.com',
        REVALIDATE_URL: 'https://www.site.com/api/revalidate',
        REVALIDATE_SECRET: '32-character-prod-revalidate-secret-here',
        IP_HASH_SALT: '32-character-prod-ip-salt-secret-value-here',
        LEAD_RETENTION_MONTHS: 24,
        PRIVACY_POLICY_VERSION: '2026-03-01.v1',
      };

      // When EMAIL_TRANSPORT is resend -> passes
      expect(EnvSchema.safeParse({ ...baseProd, EMAIL_TRANSPORT: 'resend' }).success).toBe(true);

      // When EMAIL_TRANSPORT is log in production -> fails
      expect(EnvSchema.safeParse({ ...baseProd, EMAIL_TRANSPORT: 'log' }).success).toBe(false);

      // When EMAIL_TRANSPORT is memory in production -> fails
      expect(EnvSchema.safeParse({ ...baseProd, EMAIL_TRANSPORT: 'memory' }).success).toBe(false);
    });

    it('requires EMAIL_PROVIDER_API_KEY only when EMAIL_TRANSPORT is resend', () => {
      const devLog = {
        ...mockTestEnv,
        EMAIL_TRANSPORT: 'log' as const,
        EMAIL_PROVIDER_API_KEY: undefined,
      };
      expect(EnvSchema.safeParse(devLog).success).toBe(true);

      const devResendMissingKey = {
        ...mockTestEnv,
        EMAIL_TRANSPORT: 'resend' as const,
        EMAIL_PROVIDER_API_KEY: undefined,
      };
      expect(EnvSchema.safeParse(devResendMissingKey).success).toBe(false);
    });

    it('rejects Cloudflare test keys in production (1x0000, 2x0000, 3x0000 prefixes)', () => {
      const baseProd = {
        NODE_ENV: 'production' as const,
        MONGODB_URI: 'mongodb://127.0.0.1:27017/sitedb_prod',
        PORT: 4000,
        WEB_ORIGIN: 'https://www.site.com',
        ADMIN_ORIGIN: 'https://admin.site.com',
        SESSION_SECRET: '32-character-prod-secret-must-be-random-here',
        MFA_ENCRYPTION_KEY: Buffer.alloc(32).toString('base64'),
        RECOVERY_CODE_HMAC_KEY: Buffer.alloc(32).toString('base64'),
        THROTTLE_SALT: '32-character-prod-throttle-salt-value-here',
        EMAIL_TRANSPORT: 'resend' as const,
        EMAIL_PROVIDER_API_KEY: 'resend_prod_key',
        EMAIL_FROM: 'noreply@example.com',
        LEAD_NOTIFY_TO: 'leads@example.com',
        REVALIDATE_URL: 'https://www.site.com/api/revalidate',
        REVALIDATE_SECRET: '32-character-prod-revalidate-secret-here',
        IP_HASH_SALT: '32-character-prod-ip-salt-secret-value-here',
        LEAD_RETENTION_MONTHS: 24,
        PRIVACY_POLICY_VERSION: '2026-03-01.v1',
      };

      expect(
        EnvSchema.safeParse({
          ...baseProd,
          TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
        }).success,
      ).toBe(false);

      expect(
        EnvSchema.safeParse({
          ...baseProd,
          TURNSTILE_SECRET_KEY: '2x0000000000000000000000000000000AA',
        }).success,
      ).toBe(false);

      expect(
        EnvSchema.safeParse({
          ...baseProd,
          TURNSTILE_SECRET_KEY: '3x0000000000000000000000000000000AA',
        }).success,
      ).toBe(false);

      expect(
        EnvSchema.safeParse({
          ...baseProd,
          TURNSTILE_SECRET_KEY: '0x4AAAAAAAPROD_REAL_SECRET_KEY_12345',
        }).success,
      ).toBe(true);
    });

    it('enforces PRIVACY_POLICY_VERSION rules per D2', () => {
      // In dev/test: defaults to dev-draft
      const parsedDev = EnvSchema.safeParse({ ...mockTestEnv, PRIVACY_POLICY_VERSION: undefined });
      expect(parsedDev.success).toBe(true);
      if (parsedDev.success) {
        expect(parsedDev.data.PRIVACY_POLICY_VERSION).toBe('dev-draft');
      }

      // Invalid format regex (spaces or special characters)
      expect(
        EnvSchema.safeParse({ ...mockTestEnv, PRIVACY_POLICY_VERSION: 'invalid version with space' })
          .success,
      ).toBe(false);

      // In production: required, no default, and must not equal dev-draft
      const baseProd = {
        NODE_ENV: 'production' as const,
        MONGODB_URI: 'mongodb://127.0.0.1:27017/sitedb_prod',
        PORT: 4000,
        WEB_ORIGIN: 'https://www.site.com',
        ADMIN_ORIGIN: 'https://admin.site.com',
        SESSION_SECRET: '32-character-prod-secret-must-be-random-here',
        MFA_ENCRYPTION_KEY: Buffer.alloc(32).toString('base64'),
        RECOVERY_CODE_HMAC_KEY: Buffer.alloc(32).toString('base64'),
        THROTTLE_SALT: '32-character-prod-throttle-salt-value-here',
        TURNSTILE_SECRET_KEY: '0x4AAAAAAAPROD_REAL_SECRET_KEY_12345',
        EMAIL_TRANSPORT: 'resend' as const,
        EMAIL_PROVIDER_API_KEY: 'resend_prod_key',
        EMAIL_FROM: 'noreply@example.com',
        LEAD_NOTIFY_TO: 'leads@example.com',
        REVALIDATE_URL: 'https://www.site.com/api/revalidate',
        REVALIDATE_SECRET: '32-character-prod-revalidate-secret-here',
        IP_HASH_SALT: '32-character-prod-ip-salt-secret-value-here',
        LEAD_RETENTION_MONTHS: 24,
      };

      // Missing in prod -> fails
      expect(EnvSchema.safeParse({ ...baseProd, PRIVACY_POLICY_VERSION: undefined }).success).toBe(
        false,
      );

      // Equals dev-draft in prod -> fails
      expect(
        EnvSchema.safeParse({ ...baseProd, PRIVACY_POLICY_VERSION: 'dev-draft' }).success,
      ).toBe(false);

      // Valid prod version -> succeeds
      expect(
        EnvSchema.safeParse({ ...baseProd, PRIVACY_POLICY_VERSION: '2026.03.v1' }).success,
      ).toBe(true);
    });
  });
});

