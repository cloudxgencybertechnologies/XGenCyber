import { describe, it, expect, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';

const scriptPath = path.resolve(__dirname, '../../scripts/build.mjs');
const srcDir = path.resolve(__dirname, '..');

function getSourceFiles(dir: string): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules' && entry.name !== '.next') {
        results.push(...getSourceFiles(fullPath));
      }
    } else if (
      (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx') || entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) &&
      !entry.name.includes('.test.')
    ) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('ITEM 1: build.mjs script and build environment tests', () => {
  it('running the script with RELEASE_BUILD=1 and a missing variable exits non-zero without starting next', () => {
    const result = spawnSync(process.execPath, [scriptPath], {
      env: {
        ...process.env,
        RELEASE_BUILD: '1',
        API_INTERNAL_URL: '',
        NEXT_PUBLIC_API_URL: '',
        NEXT_PUBLIC_SITE_URL: '',
        REVALIDATE_SECRET: '',
      },
      encoding: 'utf8',
    });

    expect(result.status).not.toBe(0);
    const output = (result.stdout || '') + (result.stderr || '');
    expect(output).toMatch(/RELEASE_BUILD/i);
    expect(output).not.toContain('build_dummy');
  });

  it('in dummy mode the build env contains dummy values without printing secrets (D13.1)', () => {
    const result = spawnSync(process.execPath, [scriptPath, '--dry-run'], {
      env: {
        ...process.env,
        RELEASE_BUILD: '0',
        API_INTERNAL_URL: '',
        NEXT_PUBLIC_API_URL: '',
        NEXT_PUBLIC_SITE_URL: '',
        REVALIDATE_SECRET: '',
      },
      encoding: 'utf8',
    });

    expect(result.status).toBe(0);
    const jsonLine = result.stdout.split('\n').find((l) => l.trim().startsWith('{')) || '{}';
    const parsed = JSON.parse(jsonLine);
    expect(parsed.API_INTERNAL_URL).toBe('https://build.internal');
    expect(parsed.NEXT_PUBLIC_API_URL).toBe('https://build.internal');
    expect(parsed.NEXT_PUBLIC_SITE_URL).toBe('https://build.example.com');
    expect(parsed.SECURITY_CONTACT_EMAIL).toBe('build@security.internal');
    expect(parsed.PRIVACY_POLICY_VERSION).toBe('build-dummy-policy');
    // Secrets must never be output (D13.1)
    expect(parsed.REVALIDATE_SECRET).toBeUndefined();
    expect(result.stdout).not.toContain('build_dummy_revalidate_secret');
  });

  it('in local/CI test mode preserves documented Cloudflare test keys and supplies placeholder when missing', () => {
    // 1. When NEXT_PUBLIC_TURNSTILE_SITE_KEY is set to documented Cloudflare test key, it must be preserved
    for (const testKey of [
      '1x00000000000000000000AA',
      '2x00000000000000000000AB',
      '3x00000000000000000000FF',
    ]) {
      const resultWithTestKey = spawnSync(process.execPath, [scriptPath, '--dry-run'], {
        env: {
          ...process.env,
          RELEASE_BUILD: '0',
          NEXT_PUBLIC_TURNSTILE_SITE_KEY: testKey,
        },
        encoding: 'utf8',
      });
      expect(resultWithTestKey.status).toBe(0);
      const jsonWithKey =
        resultWithTestKey.stdout.split('\n').find((l) => l.trim().startsWith('{')) || '{}';
      const parsedWithKey = JSON.parse(jsonWithKey);
      expect(parsedWithKey.NEXT_PUBLIC_TURNSTILE_SITE_KEY).toBe(testKey);
    }

    // 2. When NEXT_PUBLIC_TURNSTILE_SITE_KEY is missing, it still gets the smoke placeholder
    const resultMissingKey = spawnSync(process.execPath, [scriptPath, '--dry-run'], {
      env: {
        ...process.env,
        RELEASE_BUILD: '0',
        NEXT_PUBLIC_TURNSTILE_SITE_KEY: '',
      },
      encoding: 'utf8',
    });
    expect(resultMissingKey.status).toBe(0);
    const jsonMissing =
      resultMissingKey.stdout.split('\n').find((l) => l.trim().startsWith('{')) || '{}';
    const parsedMissing = JSON.parse(jsonMissing);
    expect(parsedMissing.NEXT_PUBLIC_TURNSTILE_SITE_KEY).toBe('0x4AAAAAAAW5h6F-smoke');
  });

  it('in release mode rejects Cloudflare test keys and missing key', () => {
    const validReleaseEnv = {
      ...process.env,
      RELEASE_BUILD: '1',
      API_INTERNAL_URL: 'https://api.example.com',
      NEXT_PUBLIC_API_URL: 'https://api.example.com',
      NEXT_PUBLIC_SITE_URL: 'https://example.com',
      REVALIDATE_SECRET: 'revalidate_secret_at_least_32_characters_long_real',
      SECURITY_CONTACT_EMAIL: 'security@real.example.com',
      PRIVACY_POLICY_VERSION: '2026-10-01',
    };

    // Release mode rejects test key
    const resTestKey = spawnSync(process.execPath, [scriptPath, '--dry-run'], {
      env: {
        ...validReleaseEnv,
        NEXT_PUBLIC_TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
      },
      encoding: 'utf8',
    });
    expect(resTestKey.status).not.toBe(0);
    const outputTestKey = (resTestKey.stdout || '') + (resTestKey.stderr || '');
    expect(outputTestKey).toMatch(/NEXT_PUBLIC_TURNSTILE_SITE_KEY/);

    // Release mode rejects missing key
    const resMissingKey = spawnSync(process.execPath, [scriptPath, '--dry-run'], {
      env: {
        ...validReleaseEnv,
        NEXT_PUBLIC_TURNSTILE_SITE_KEY: '',
      },
      encoding: 'utf8',
    });
    expect(resMissingKey.status).not.toBe(0);
    const outputMissing = (resMissingKey.stdout || '') + (resMissingKey.stderr || '');
    expect(outputMissing).toMatch(/NEXT_PUBLIC_TURNSTILE_SITE_KEY/);
  });

  it('scanner test fails if build.internal or build.example.com appears in any file under apps/web/src', () => {
    const files = getSourceFiles(srcDir);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content).not.toContain('build.internal');
      expect(content).not.toContain('build.example.com');
    }
  });

  it('resolves API URLs and site URL from .env.local when not set in process.env', async () => {
    const { resolveLocalEnv } = await import('../../scripts/build.mjs');
    const localEnv = {
      NEXT_PUBLIC_API_URL: 'http://localhost:4000',
      API_INTERNAL_URL: 'http://localhost:4000',
      NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
    };
    const resolved = resolveLocalEnv({}, localEnv);
    expect(resolved.NEXT_PUBLIC_API_URL).toBe('http://localhost:4000');
    expect(resolved.API_INTERNAL_URL).toBe('http://localhost:4000');
    expect(resolved.NEXT_PUBLIC_SITE_URL).toBe('http://localhost:3000');
  });

  it('enforces precedence: process.env wins over .env.local, which wins over placeholder', async () => {
    const { resolveLocalEnv } = await import('../../scripts/build.mjs');
    const env = {
      NEXT_PUBLIC_API_URL: 'http://custom-api:9000',
    };
    const localEnv = {
      NEXT_PUBLIC_API_URL: 'http://localhost:4000',
      API_INTERNAL_URL: 'http://localhost:4000',
      NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
    };
    const resolved = resolveLocalEnv(env, localEnv);
    expect(resolved.NEXT_PUBLIC_API_URL).toBe('http://custom-api:9000');
    expect(resolved.API_INTERNAL_URL).toBe('http://localhost:4000');
    expect(resolved.NEXT_PUBLIC_SITE_URL).toBe('http://localhost:3000');
    expect(resolved.SECURITY_CONTACT_EMAIL).toBe('build@security.internal');
  });

  it('prints a loud warning when NEXT_PUBLIC_API_URL falls back to placeholder', async () => {
    const nodeConsole = await import('node:console');
    const { resolveLocalEnv } = await import('../../scripts/build.mjs');
    const spy = vi.spyOn(nodeConsole.default, 'warn').mockImplementation(() => {});
    try {
      const resolved = resolveLocalEnv({}, {});
      expect(resolved.NEXT_PUBLIC_API_URL).toBe('https://build.internal');
      expect(spy).toHaveBeenCalledWith(
        '[build] WARNING: NEXT_PUBLIC_API_URL not set, forms will POST to build.internal'
      );
    } finally {
      spy.mockRestore();
    }
  });
});


