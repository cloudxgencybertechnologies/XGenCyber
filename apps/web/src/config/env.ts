import { z } from '@site/shared';

const originWithoutPathRegex = /^https?:\/\/[a-zA-Z0-9.-]+(?::[0-9]+)?$/;

export const WebEnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_INTERNAL_URL: z
      .string()
      .trim()
      .regex(originWithoutPathRegex, 'API_INTERNAL_URL must be an origin without a path (e.g. http://localhost:4000)'),
    NEXT_PUBLIC_API_URL: z
      .string()
      .trim()
      .regex(originWithoutPathRegex, 'NEXT_PUBLIC_API_URL must be an origin without a path (e.g. http://localhost:4000)'),
    NEXT_PUBLIC_SITE_URL: z.string().trim().url(),
    REVALIDATE_SECRET: z.string().min(32, 'REVALIDATE_SECRET must be at least 32 characters'),
    SECURITY_CONTACT_EMAIL: z
      .string()
      .trim()
      .email('SECURITY_CONTACT_EMAIL must be a valid email address')
      .default('security@example.invalid'),
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().trim().optional(),
    PRIVACY_POLICY_VERSION: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9._-]{1,50}$/, 'PRIVACY_POLICY_VERSION must match ^[A-Za-z0-9._-]{1,50}$')
      .default('dev-draft'),
    RELEASE_BUILD: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production') {
      const isLocalBuild =
        (data.RELEASE_BUILD ?? process.env['RELEASE_BUILD']) === '0';

      if (!isLocalBuild && !data.NEXT_PUBLIC_SITE_URL.startsWith('https://')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['NEXT_PUBLIC_SITE_URL'],
          message: 'NEXT_PUBLIC_SITE_URL must use https:// in production',
        });
      }

      const forbiddenSecretPrefixes = [
        'default',
        'secret',
        'password',
        'local',
        'placeholder',
        'change',
        'dev-',
        'test-',
        'your_',
        'example',
        'todo',
      ];
      if (
        forbiddenSecretPrefixes.some((prefix) =>
          data.REVALIDATE_SECRET.toLowerCase().startsWith(prefix),
        )
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['REVALIDATE_SECRET'],
          message: 'REVALIDATE_SECRET cannot use default or placeholder prefixes in production',
        });
      }

      if (new Set(data.REVALIDATE_SECRET).size <= 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['REVALIDATE_SECRET'],
          message: 'REVALIDATE_SECRET cannot be a single repeated character in production',
        });
      }

      if (
        !data.SECURITY_CONTACT_EMAIL ||
        data.SECURITY_CONTACT_EMAIL === 'security@example.invalid'
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['SECURITY_CONTACT_EMAIL'],
          message: 'SECURITY_CONTACT_EMAIL is required in production and cannot use the development default',
        });
      }

      const forbiddenEmailPlaceholders = [
        'example.com',
        'example.org',
        'example.net',
        'example.invalid',
        '[',
        'placeholder',
      ];
      if (
        forbiddenEmailPlaceholders.some((p) =>
          data.SECURITY_CONTACT_EMAIL.toLowerCase().includes(p)
        )
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['SECURITY_CONTACT_EMAIL'],
          message: 'SECURITY_CONTACT_EMAIL cannot be a placeholder in production',
        });
      }

      if (data.NEXT_PUBLIC_TURNSTILE_SITE_KEY) {
        const forbiddenTurnstilePrefixes = ['1x0000', '2x0000', '3x0000'];
        if (
          !isLocalBuild &&
          forbiddenTurnstilePrefixes.some((prefix) =>
            data.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.startsWith(prefix),
          )
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['NEXT_PUBLIC_TURNSTILE_SITE_KEY'],
            message: 'Cloudflare test Turnstile keys are rejected in production',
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
    }
  });

export type WebEnv = z.infer<typeof WebEnvSchema>;

export function validateWebEnv(raw: Record<string, unknown> = process.env): WebEnv {
  const result = WebEnvSchema.safeParse(raw);
  if (!result.success) {
    const isProd = raw['NODE_ENV'] === 'production';
    if (isProd) {
      const invalidVarNames = Array.from(
        new Set(
          result.error.issues.map((e) => {
            const varName = e.path.length > 0 ? e.path.join('.') : 'ENVIRONMENT';
            return `${varName} (${e.message})`;
          }),
        ),
      ).join(', ');
      throw new Error(`Invalid web environment configuration: missing or invalid variables: ${invalidVarNames}`);
    }
    const errorDetails = result.error.issues
      .map((e) => `${e.path.join('.')}: ${e.message}`)
      .join('; ');
    throw new Error(`Invalid web environment configuration: ${errorDetails}`);
  }
  return result.data;
}

const isProduction = process.env['NODE_ENV'] === 'production';

export const webEnv = validateWebEnv({
  NODE_ENV: process.env['NODE_ENV'] ?? 'development',
  API_INTERNAL_URL: isProduction
    ? process.env['API_INTERNAL_URL']
    : (process.env['API_INTERNAL_URL'] ?? 'http://localhost:4000'),
  NEXT_PUBLIC_API_URL: isProduction
    ? process.env['NEXT_PUBLIC_API_URL']
    : (process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:4000'),
  NEXT_PUBLIC_SITE_URL: isProduction
    ? process.env['NEXT_PUBLIC_SITE_URL']
    : (process.env['NEXT_PUBLIC_SITE_URL'] ?? 'http://localhost:3000'),
  REVALIDATE_SECRET: isProduction
    ? process.env['REVALIDATE_SECRET']
    : (process.env['REVALIDATE_SECRET'] ?? 'local_dev_mock_revalidate_secret_key_32chars_minimum'),
  SECURITY_CONTACT_EMAIL: isProduction
    ? process.env['SECURITY_CONTACT_EMAIL']
    : (process.env['SECURITY_CONTACT_EMAIL'] ?? 'security@example.invalid'),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env['NEXT_PUBLIC_TURNSTILE_SITE_KEY'],
  PRIVACY_POLICY_VERSION: isProduction
    ? process.env['PRIVACY_POLICY_VERSION']
    : (process.env['PRIVACY_POLICY_VERSION'] ?? 'dev-draft'),
  RELEASE_BUILD: process.env['RELEASE_BUILD'],
});
