import { z } from 'zod';

const originRegex = /^https?:\/\/[a-zA-Z0-9.-]+(?::[0-9]+)?$/;

export const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1024).max(65535).default(4000),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
    RATE_LIMIT_STORE: z.enum(['memory', 'redis', 'mongo']).default('memory'),

    SERVER_KEEP_ALIVE_TIMEOUT: z.coerce.number().int().min(1000).default(5000),
    SERVER_HEADERS_TIMEOUT: z.coerce.number().int().min(1000).default(31000),
    SERVER_REQUEST_TIMEOUT: z.coerce.number().int().min(1000).default(32000),

    SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
    SESSION_COOKIE_NAME: z.string().min(1).default('sid'),
    MFA_ENCRYPTION_KEY: z
      .string()
      .min(1, 'MFA_ENCRYPTION_KEY is required')
      .refine(
        (val) => {
          try {
            const buf = Buffer.from(val, 'base64');
            return buf.length === 32;
          } catch {
            return false;
          }
        },
        { message: 'MFA_ENCRYPTION_KEY must decode to exactly 32 bytes from base64' },
      ),

    RECOVERY_CODE_HMAC_KEY: z
      .string()
      .min(1, 'RECOVERY_CODE_HMAC_KEY is required')
      .refine(
        (val) => {
          try {
            const buf = Buffer.from(val, 'base64');
            return buf.length === 32;
          } catch {
            return false;
          }
        },
        { message: 'RECOVERY_CODE_HMAC_KEY must decode to exactly 32 bytes from base64' },
      ),

    THROTTLE_SALT: z.string().min(32, 'THROTTLE_SALT must be at least 32 characters'),

    WEB_ORIGIN: z
      .string()
      .regex(originRegex, 'WEB_ORIGIN must be a valid origin without path or trailing slash'),
    ADMIN_ORIGIN: z
      .string()
      .regex(originRegex, 'ADMIN_ORIGIN must be a valid origin without path or trailing slash'),

    TURNSTILE_SECRET_KEY: z.string().optional(),
    EMAIL_TRANSPORT: z.enum(['resend', 'log', 'memory']).default('log'),
    EMAIL_PROVIDER_API_KEY: z.string().optional(),
    EMAIL_TIMEOUT_MS: z.coerce.number().int().min(500).default(5000),
    TURNSTILE_TIMEOUT_MS: z.coerce.number().int().min(500).default(5000),
    EMAIL_FROM: z.string().email('EMAIL_FROM must be a valid email'),
    LEAD_NOTIFY_TO: z.string().email('LEAD_NOTIFY_TO must be a valid email'),
    PRIVACY_POLICY_VERSION: z
      .string()
      .regex(/^[A-Za-z0-9._-]{1,50}$/, 'PRIVACY_POLICY_VERSION must match ^[A-Za-z0-9._-]{1,50}$')
      .optional(),

    REVALIDATE_URL: z.string().url('REVALIDATE_URL must be a valid URL'),
    REVALIDATE_SECRET: z.string().min(16, 'REVALIDATE_SECRET must be at least 16 characters'),

    // Uploads storage directory (M12-3.3)
    UPLOADS_DIR: z.string().min(1).default('./data/uploads'),

    // IP Hash Salt: strictly minimum 32 characters (SEC-043)
    IP_HASH_SALT: z.string().min(32, 'IP_HASH_SALT must be at least 32 characters'),

    // Argon2id parameters (configurable via env; defaults to RFC 9106 second recommendation)
    ARGON2_MEMORY_COST: z.coerce.number().int().min(8192).default(65536), // 64 MiB (in KiB)
    ARGON2_TIME_COST: z.coerce.number().int().min(1).default(3),
    ARGON2_PARALLELISM: z.coerce.number().int().min(1).default(4),
    ARGON2_MAX_CONCURRENT: z.coerce.number().int().min(1).default(4),

    // Lead retention in months: no default in production; dev default 24
    LEAD_RETENTION_MONTHS: z.coerce
      .number()
      .int()
      .min(1, 'LEAD_RETENTION_MONTHS must be at least 1 month')
      .optional(),

    // Optional dedicated MongoDB test URI (defaults to 127.0.0.1:27017 in tests)
    MONGODB_TEST_URI: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    // Project convention (not stated in Node docs): server.headersTimeout must exceed server.keepAliveTimeout
    if (data.SERVER_HEADERS_TIMEOUT <= data.SERVER_KEEP_ALIVE_TIMEOUT) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SERVER_HEADERS_TIMEOUT'],
        message:
          'SERVER_HEADERS_TIMEOUT must be strictly greater than SERVER_KEEP_ALIVE_TIMEOUT per project convention (not stated in Node docs)',
      });
    }

    // EMAIL_PROVIDER_API_KEY required only when EMAIL_TRANSPORT is resend
    if (data.EMAIL_TRANSPORT === 'resend') {
      if (!data.EMAIL_PROVIDER_API_KEY || data.EMAIL_PROVIDER_API_KEY.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['EMAIL_PROVIDER_API_KEY'],
          message: 'EMAIL_PROVIDER_API_KEY is required when EMAIL_TRANSPORT is resend',
        });
      }
    }

    if (data.NODE_ENV === 'production') {
      if (data.EMAIL_TRANSPORT !== 'resend') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['EMAIL_TRANSPORT'],
          message: 'EMAIL_TRANSPORT must be resend in production',
        });
      }

      if (!data.WEB_ORIGIN.startsWith('https://')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['WEB_ORIGIN'],
          message: 'WEB_ORIGIN must use https in production',
        });
      }
      if (!data.ADMIN_ORIGIN.startsWith('https://')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ADMIN_ORIGIN'],
          message: 'ADMIN_ORIGIN must use https in production',
        });
      }

      const placeholderPrefixes = [
        'change-me',
        'changeme',
        'placeholder',
        'dummy-',
        'dummy_',
        'todo-',
        'todo_',
        'example',
        'your_',
        'dev-',
        'test-',
      ];
      const placeholderExact = new Set([
        'change-me',
        'changeme',
        'placeholder',
        'dummy',
        'example',
        'todo',
        'changethis',
        'default',
      ]);
      const fieldsToCheck: Array<keyof typeof data> = [
        'SESSION_SECRET',
        'REVALIDATE_SECRET',
        'IP_HASH_SALT',
        'TURNSTILE_SECRET_KEY',
        'THROTTLE_SALT',
        'RECOVERY_CODE_HMAC_KEY',
      ];

      for (const field of fieldsToCheck) {
        const val = String(data[field] ?? '').trim().toLowerCase();
        const isPlaceholder =
          placeholderExact.has(val) || placeholderPrefixes.some((prefix) => val.startsWith(prefix));

        if (isPlaceholder) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [field],
            message: `${field} must not contain placeholder values in production`,
          });
        }
      }

      if (!data.TURNSTILE_SECRET_KEY || data.TURNSTILE_SECRET_KEY.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['TURNSTILE_SECRET_KEY'],
          message: 'TURNSTILE_SECRET_KEY is required in production',
        });
      } else {
        const turnstileKey = data.TURNSTILE_SECRET_KEY.trim();
        if (
          turnstileKey.startsWith('1x0000') ||
          turnstileKey.startsWith('2x0000') ||
          turnstileKey.startsWith('3x0000')
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['TURNSTILE_SECRET_KEY'],
            message: 'Cloudflare test keys are not permitted in production',
          });
        }
      }

      if (data.PRIVACY_POLICY_VERSION === undefined || data.PRIVACY_POLICY_VERSION.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['PRIVACY_POLICY_VERSION'],
          message: 'PRIVACY_POLICY_VERSION is required in production',
        });
      } else if (data.PRIVACY_POLICY_VERSION === 'dev-draft') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['PRIVACY_POLICY_VERSION'],
          message: 'PRIVACY_POLICY_VERSION must not equal dev-draft in production',
        });
      }

      if (data.LEAD_RETENTION_MONTHS === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['LEAD_RETENTION_MONTHS'],
          message: 'LEAD_RETENTION_MONTHS is required with no default in production',
        });
      }
    }
  })
  .transform((data) => ({
    ...data,
    TURNSTILE_SECRET_KEY: data.TURNSTILE_SECRET_KEY || '1x0000000000000000000000000000000AA',
    PRIVACY_POLICY_VERSION: data.PRIVACY_POLICY_VERSION ?? 'dev-draft',
    LEAD_RETENTION_MONTHS: data.LEAD_RETENTION_MONTHS ?? 24, // dev/test default: 24 months
  }));

export type Env = z.infer<typeof EnvSchema>;

export function formatEnvErrors(error: z.ZodError): string[] {
  // Format only variable names and rules/messages, NEVER received values (SEC-060, SEC-061)
  return error.issues.map((issue) => {
    const path = issue.path.join('.');
    return `${path}: ${issue.message}`;
  });
}

export function validateEnv(source: Record<string, unknown> = process.env): Env {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    const errors = formatEnvErrors(result.error);
    const message = `[FATAL] Environment validation failed:\n  - ${errors.join('\n  - ')}`;
    process.stderr.write(`${message}\n`);
    throw new Error(message);
  }
  return result.data;
}
