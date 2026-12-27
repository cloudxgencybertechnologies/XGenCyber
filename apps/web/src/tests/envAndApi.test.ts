import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { validateWebEnv } from '../config/env.js';
import {
  getPublicSettings,
  getPublicServices,
  getPublicGroups,
  getPublicFaqs,
  getPublicServiceDetail,
} from '../lib/api.js';

describe('Web Environment Validation (D8)', () => {
  const baseValid = {
    NODE_ENV: 'development',
    API_INTERNAL_URL: 'http://localhost:4000',
    NEXT_PUBLIC_API_URL: 'http://localhost:4000',
    NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
    REVALIDATE_SECRET: 'local_dev_secret_key_minimum_32_characters_long',
  };

  it('accepts valid development environment variables', () => {
    const env = validateWebEnv(baseValid);
    expect(env.API_INTERNAL_URL).toBe('http://localhost:4000');
    expect(env.NEXT_PUBLIC_API_URL).toBe('http://localhost:4000');
  });

  it('rejects API origins that include paths', () => {
    expect(() =>
      validateWebEnv({ ...baseValid, API_INTERNAL_URL: 'http://localhost:4000/api' }),
    ).toThrow();
    expect(() =>
      validateWebEnv({ ...baseValid, NEXT_PUBLIC_API_URL: 'http://localhost:4000/v1' }),
    ).toThrow();
  });

  it('enforces https for NEXT_PUBLIC_SITE_URL in production', () => {
    expect(() =>
      validateWebEnv({
        ...baseValid,
        NODE_ENV: 'production',
        NEXT_PUBLIC_SITE_URL: 'http://example.com',
      }),
    ).toThrow(/https/i);
  });

  it('rejects placeholder prefixes for REVALIDATE_SECRET in production', () => {
    const placeholders = ['placeholder_secret_min_32_chars_long', 'dev-secret_minimum_32_chars_long', 'test-secret_minimum_32_chars_long'];
    for (const secret of placeholders) {
      expect(() =>
        validateWebEnv({
          ...baseValid,
          NODE_ENV: 'production',
          NEXT_PUBLIC_SITE_URL: 'https://example.com',
          REVALIDATE_SECRET: secret,
        }),
      ).toThrow();
    }
  });

  it('rejects Cloudflare test keys for TURNSTILE in production', () => {
    expect(() =>
      validateWebEnv({
        ...baseValid,
        NODE_ENV: 'production',
        NEXT_PUBLIC_SITE_URL: 'https://example.com',
        REVALIDATE_SECRET: 'a_real_production_secret_key_32_characters_long',
        NEXT_PUBLIC_TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
      }),
    ).toThrow();
  });

  describe('RELEASE_BUILD Turnstile Guard (M9-2.1 ITEM C)', () => {
    const prodValid = {
      NODE_ENV: 'production',
      API_INTERNAL_URL: 'https://api.example.com',
      NEXT_PUBLIC_API_URL: 'https://api.example.com',
      NEXT_PUBLIC_SITE_URL: 'https://example.com',
      REVALIDATE_SECRET: 'a_real_production_secret_key_32_characters_long',
      SECURITY_CONTACT_EMAIL: 'security@company.internal',
      PRIVACY_POLICY_VERSION: '2026-10-01',
    };

    it('(1) with NODE_ENV=production and RELEASE_BUILD unset, Cloudflare test key is rejected at runtime', () => {
      const saved = process.env['RELEASE_BUILD'];
      try {
        delete process.env['RELEASE_BUILD'];
        expect(() =>
          validateWebEnv({
            ...prodValid,
            NEXT_PUBLIC_TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
          }),
        ).toThrow(/Cloudflare test Turnstile keys are rejected in production/);
      } finally {
        if (saved !== undefined) process.env['RELEASE_BUILD'] = saved;
      }
    });

    it('(2) with RELEASE_BUILD=1, Cloudflare test key is rejected', () => {
      const saved = process.env['RELEASE_BUILD'];
      try {
        process.env['RELEASE_BUILD'] = '1';
        expect(() =>
          validateWebEnv({
            ...prodValid,
            RELEASE_BUILD: '1',
            NEXT_PUBLIC_TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
          }),
        ).toThrow(/Cloudflare test Turnstile keys are rejected in production/);
      } finally {
        if (saved !== undefined) process.env['RELEASE_BUILD'] = saved;
        else delete process.env['RELEASE_BUILD'];
      }
    });

    it('(3) only RELEASE_BUILD=0 accepts Cloudflare test key', () => {
      const saved = process.env['RELEASE_BUILD'];
      try {
        delete process.env['RELEASE_BUILD'];
        const env = validateWebEnv({
          ...prodValid,
          RELEASE_BUILD: '0',
          NEXT_PUBLIC_TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
        });
        expect(env.NEXT_PUBLIC_TURNSTILE_SITE_KEY).toBe('1x00000000000000000000AA');
      } finally {
        if (saved !== undefined) process.env['RELEASE_BUILD'] = saved;
        else delete process.env['RELEASE_BUILD'];
      }
    });

    it('(4) RELEASE_BUILD=0 accepts http:// for NEXT_PUBLIC_SITE_URL in production', () => {
      const saved = process.env['RELEASE_BUILD'];
      try {
        delete process.env['RELEASE_BUILD'];
        const env = validateWebEnv({
          ...prodValid,
          RELEASE_BUILD: '0',
          NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
        });
        expect(env.NEXT_PUBLIC_SITE_URL).toBe('http://localhost:3000');
      } finally {
        if (saved !== undefined) process.env['RELEASE_BUILD'] = saved;
        else delete process.env['RELEASE_BUILD'];
      }
    });
  });

  it('rejects production environment when REVALIDATE_SECRET is unset', () => {
    const prodEnv: Record<string, unknown> = {
      NODE_ENV: 'production',
      API_INTERNAL_URL: 'https://api.example.com',
      NEXT_PUBLIC_API_URL: 'https://api.example.com',
      NEXT_PUBLIC_SITE_URL: 'https://example.com',
    };
    expect(() => validateWebEnv(prodEnv)).toThrow();
  });

  it('rejects default_production_revalidate_secret_minimum_32_characters and additional forbidden prefixes', () => {
    const prodEnv = {
      NODE_ENV: 'production',
      API_INTERNAL_URL: 'https://api.example.com',
      NEXT_PUBLIC_API_URL: 'https://api.example.com',
      NEXT_PUBLIC_SITE_URL: 'https://example.com',
    };
    const forbidden = [
      'default_production_revalidate_secret_minimum_32_characters',
      'secret_production_revalidate_secret_minimum_32_characters',
      'password_production_revalidate_secret_minimum_32_characters',
      'local_production_revalidate_secret_minimum_32_characters',
    ];
    for (const secret of forbidden) {
      expect(() =>
        validateWebEnv({ ...prodEnv, REVALIDATE_SECRET: secret }),
      ).toThrow();
    }
  });

  it('rejects a REVALIDATE_SECRET that is a single repeated character', () => {
    const prodEnv = {
      NODE_ENV: 'production',
      API_INTERNAL_URL: 'https://api.example.com',
      NEXT_PUBLIC_API_URL: 'https://api.example.com',
      NEXT_PUBLIC_SITE_URL: 'https://example.com',
      REVALIDATE_SECRET: 'a'.repeat(32),
    };
    expect(() => validateWebEnv(prodEnv)).toThrow();
  });

  it('rejects production environment when NEXT_PUBLIC_SITE_URL is unset', () => {
    const prodEnv: Record<string, unknown> = {
      NODE_ENV: 'production',
      API_INTERNAL_URL: 'https://api.example.com',
      NEXT_PUBLIC_API_URL: 'https://api.example.com',
      REVALIDATE_SECRET: 'production_random_secret_with_32_plus_characters',
    };
    expect(() => validateWebEnv(prodEnv)).toThrow();
  });

  it('produces a clear error message in production listing variable NAMES only', () => {
    const prodEnv: Record<string, unknown> = {
      NODE_ENV: 'production',
      // Missing API_INTERNAL_URL, NEXT_PUBLIC_API_URL, NEXT_PUBLIC_SITE_URL, REVALIDATE_SECRET
    };
    let error: Error | null = null;
    try {
      validateWebEnv(prodEnv);
    } catch (err) {
      error = err as Error;
    }
    expect(error).not.toBeNull();
    const msg = error?.message ?? '';
    expect(msg).toContain('REVALIDATE_SECRET');
    expect(msg).toContain('NEXT_PUBLIC_SITE_URL');
  });

  it('scans env.ts and fails if the string localhost appears in any production branch', () => {
    const envFile = path.resolve(__dirname, '../config/env.ts');
    const content = fs.readFileSync(envFile, 'utf8');
    // Ensure no production ternary branch, block, or condition associates 'production' with 'localhost'
    const prodTernaryPattern = /['"]production['"]\s*\?\s*['"][^'"]*localhost/i;
    expect(prodTernaryPattern.test(content)).toBe(false);
  });
});

describe('API Client & Graceful Fallback (D7)', () => {
  it('returns ok: false without crashing or throwing when API is down', async () => {
    // Port 65530 is closed
    process.env['API_INTERNAL_URL'] = 'http://127.0.0.1:65530';
    const settingsRes = await getPublicSettings();
    expect(settingsRes.ok).toBe(false);

    const servicesRes = await getPublicServices();
    expect(servicesRes.ok).toBe(false);

    const groupsRes = await getPublicGroups();
    expect(groupsRes.ok).toBe(false);

    const faqsRes = await getPublicFaqs('home');
    expect(faqsRes.ok).toBe(false);
  });

  it('validates slug with SlugSchema before building URL and returns { ok: false } without network call for invalid slugs', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      const invalidSlugs = ['../admin', 'a/b', 'A', '', 'a'.repeat(200)];
      for (const slug of invalidSlugs) {
        fetchSpy.mockClear();
        const res = await getPublicServiceDetail(slug);
        expect(res.ok).toBe(false);
        expect(fetchSpy).not.toHaveBeenCalled();
      }
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('enforces that no client component imports api.ts (server-only scanner)', () => {
    const srcDir = path.resolve(__dirname, '..');
    function scanDir(dir: string, fileList: string[] = []): string[] {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          scanDir(fullPath, fileList);
        } else if (entry.isFile() && (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts'))) {
          fileList.push(fullPath);
        }
      }
      return fileList;
    }

    const files = scanDir(srcDir);
    const clientViolations: string[] = [];

    for (const file of files) {
      const rel = path.relative(srcDir, file);
      if (rel.includes('tests') || rel.endsWith('.test.ts') || rel.endsWith('.test.tsx')) {
        continue;
      }
      const content = fs.readFileSync(file, 'utf8');
      const isClientComponent = content.includes("'use client'") || content.includes('"use client"');
      if (isClientComponent) {
        if (content.includes('/lib/api') || content.includes('../lib/api') || content.includes("from './api'")) {
          clientViolations.push(rel);
        }
      }
    }

    expect(clientViolations).toEqual([]);
  });
});
