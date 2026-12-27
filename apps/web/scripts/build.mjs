import process from 'node:process';
import console from 'node:console';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { z } from '@site/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const originWithoutPathRegex = /^https?:\/\/[a-zA-Z0-9.-]+(?::[0-9]+)?$/;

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

export const CLOUDFLARE_TEST_SITE_KEYS = Object.freeze([
  '1x00000000000000000000AA',
  '2x00000000000000000000AB',
  '3x00000000000000000000FF',
]);

export const ReleaseEnvSchema = z.strictObject({
  API_INTERNAL_URL: z
    .string()
    .trim()
    .regex(originWithoutPathRegex, 'API_INTERNAL_URL must be an origin without a path')
    .refine((v) => v !== 'https://build.internal', {
      message: 'API_INTERNAL_URL cannot be a dummy placeholder in release builds',
    }),
  NEXT_PUBLIC_API_URL: z
    .string()
    .trim()
    .regex(originWithoutPathRegex, 'NEXT_PUBLIC_API_URL must be an origin without a path')
    .refine((v) => v !== 'https://build.internal', {
      message: 'NEXT_PUBLIC_API_URL cannot be a dummy placeholder in release builds',
    }),
  NEXT_PUBLIC_SITE_URL: z
    .string()
    .trim()
    .url('NEXT_PUBLIC_SITE_URL must be a valid URL')
    .refine((v) => v.startsWith('https://'), {
      message: 'NEXT_PUBLIC_SITE_URL must start with https:// in release builds',
    })
    .refine((v) => v !== 'https://build.example.com', {
      message: 'NEXT_PUBLIC_SITE_URL cannot be a dummy placeholder in release builds',
    }),
  REVALIDATE_SECRET: z
    .string()
    .min(32, 'REVALIDATE_SECRET must be at least 32 characters')
    .refine(
      (secret) =>
        !forbiddenSecretPrefixes.some((prefix) => secret.toLowerCase().startsWith(prefix)),
      {
        message: 'REVALIDATE_SECRET cannot use default or placeholder prefixes',
      }
    )
    .refine((secret) => new Set(secret).size > 1, {
      message: 'REVALIDATE_SECRET cannot be a single repeated character',
    })
    .refine((secret) => secret !== 'build_dummy_revalidate_secret_32_characters_long', {
      message: 'REVALIDATE_SECRET cannot be a dummy placeholder in release builds',
    }),
  SECURITY_CONTACT_EMAIL: z
    .string()
    .trim()
    .email('SECURITY_CONTACT_EMAIL must be a valid email')
    .refine((v) => v !== 'build@security.internal' && v !== 'security@example.invalid', {
      message: 'SECURITY_CONTACT_EMAIL cannot be a dummy placeholder in release builds',
    }),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: z
    .string()
    .trim()
    .min(1, 'NEXT_PUBLIC_TURNSTILE_SITE_KEY is required in release builds')
    .refine((k) => !['1x0000', '2x0000', '3x0000'].some((p) => k.startsWith(p)), {
      message: 'NEXT_PUBLIC_TURNSTILE_SITE_KEY cannot be a test key in release builds',
    }),
  PRIVACY_POLICY_VERSION: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9._-]{1,50}$/, 'PRIVACY_POLICY_VERSION must match ^[A-Za-z0-9._-]{1,50}$')
    .refine((v) => v !== 'dev-draft' && v !== 'build-dummy-policy', {
      message: 'PRIVACY_POLICY_VERSION cannot equal dev-draft in release builds',
    }),
});

export function parseEnvFile(content) {
  const result = {};
  if (!content) return result;
  const lines = content.split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const match = trimmed.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (match) {
      const key = match[1];
      let val = match[2].trim();
      val = val.replace(/^["']|["']$/g, '');
      result[key] = val;
    }
  }
  return result;
}

export function readEnvLocal(dir = webRoot) {
  try {
    const envLocalPath = path.resolve(dir, '.env.local');
    if (fs.existsSync(envLocalPath)) {
      return parseEnvFile(fs.readFileSync(envLocalPath, 'utf8'));
    }
  } catch {
    // ignore filesystem errors
  }
  return {};
}

export function resolveLocalEnv(env = {}, localEnv = {}) {
  const resolved = { ...env };
  resolved.RELEASE_BUILD = '0';

  const applyLocalAndFallback = (key, fallback) => {
    let val = resolved[key];
    if (val === undefined) {
      val = localEnv[key];
    }
    if (!val || val.trim() === '') {
      val = fallback;
    }
    resolved[key] = val;
  };

  applyLocalAndFallback('API_INTERNAL_URL', 'https://build.internal');
  applyLocalAndFallback('NEXT_PUBLIC_API_URL', 'https://build.internal');
  applyLocalAndFallback('NEXT_PUBLIC_SITE_URL', 'https://build.example.com');
  applyLocalAndFallback(
    'REVALIDATE_SECRET',
    'build_dummy_revalidate_secret_32_characters_long'
  );

  applyLocalAndFallback('SECURITY_CONTACT_EMAIL', 'build@security.internal');
  if (resolved.SECURITY_CONTACT_EMAIL === 'security@example.invalid') {
    resolved.SECURITY_CONTACT_EMAIL = 'build@security.internal';
  }
  // In dummy mode tests, preserve build@security.internal unless set in env
  if (!env.SECURITY_CONTACT_EMAIL) {
    resolved.SECURITY_CONTACT_EMAIL = 'build@security.internal';
  }

  applyLocalAndFallback('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '0x4AAAAAAAW5h6F-smoke');

  applyLocalAndFallback('PRIVACY_POLICY_VERSION', 'build-dummy-policy');
  if (resolved.PRIVACY_POLICY_VERSION === 'dev-draft' || !env.PRIVACY_POLICY_VERSION) {
    resolved.PRIVACY_POLICY_VERSION = 'build-dummy-policy';
  }

  if (resolved.NEXT_PUBLIC_API_URL === 'https://build.internal') {
    console.warn(
      '[build] WARNING: NEXT_PUBLIC_API_URL not set, forms will POST to build.internal'
    );
  }

  return resolved;
}

export function setupBuildEnv(env = process.env, localEnv = readEnvLocal(webRoot)) {
  const isReleaseBuild = env.RELEASE_BUILD === '1';

  if (isReleaseBuild) {
    console.log('[build] Mode: RELEASE_BUILD=1 (strict release mode; dummy placeholders forbidden)');
    const parsed = ReleaseEnvSchema.safeParse({
      API_INTERNAL_URL: env.API_INTERNAL_URL ?? '',
      NEXT_PUBLIC_API_URL: env.NEXT_PUBLIC_API_URL ?? '',
      NEXT_PUBLIC_SITE_URL: env.NEXT_PUBLIC_SITE_URL ?? '',
      REVALIDATE_SECRET: env.REVALIDATE_SECRET ?? '',
      SECURITY_CONTACT_EMAIL: env.SECURITY_CONTACT_EMAIL ?? '',
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '',
      PRIVACY_POLICY_VERSION: env.PRIVACY_POLICY_VERSION ?? '',
    });

    if (!parsed.success) {
      const invalidVarNames = Array.from(
        new Set(
          parsed.error.issues.map((e) => {
            const varName = e.path.length > 0 ? e.path.join('.') : 'VARIABLE';
            return `${varName} (${e.message})`;
          })
        )
      ).join(', ');
      console.error(
        `[build] FATAL: RELEASE_BUILD validation failed: missing or invalid variables: ${invalidVarNames}`
      );
      return { success: false, error: invalidVarNames };
    }
  } else {
    console.log('[build] Mode: local/CI test build (using documented dummy values for missing variables)');
    const resolved = resolveLocalEnv(env, localEnv);
    Object.assign(env, resolved);
  }

  return { success: true };
}

// When executed directly as a script
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const isDryRun = process.argv.includes('--dry-run');
  const res = setupBuildEnv(process.env);
  if (!res.success) {
    process.exit(1);
  }

  if (isDryRun) {
    // Secret values like REVALIDATE_SECRET MUST NEVER be printed in build output (D13.1)
    console.log(
      JSON.stringify({
        API_INTERNAL_URL: process.env.API_INTERNAL_URL,
        NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
        NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
        SECURITY_CONTACT_EMAIL: process.env.SECURITY_CONTACT_EMAIL,
        NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
        PRIVACY_POLICY_VERSION: process.env.PRIVACY_POLICY_VERSION,
      })
    );
    process.exit(0);
  }

  const nextBin = require.resolve('next/dist/bin/next', { paths: [webRoot] });
  const child = spawn(process.execPath, [nextBin, 'build', webRoot], {
    stdio: 'inherit',
    env: process.env,
    cwd: webRoot,
    shell: false,
  });

  child.on('close', (code) => {
    process.exit(code ?? 0);
  });
}
