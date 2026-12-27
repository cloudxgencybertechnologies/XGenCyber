import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';

vi.mock('next/font/google', () => ({
  Inter: () => ({ variable: '--font-inter' }),
  Instrument_Serif: () => ({ variable: '--font-instrument-serif' }),
  JetBrains_Mono: () => ({ variable: '--font-jetbrains-mono' }),
}));

import { shouldAllowTurnstile } from '../lib/routes';
import { buildCsp } from '../lib/csp';
import { proxy } from '../proxy';
import { metadata as layoutMetadata } from '../app/layout';
import { metadata as homeMetadata } from '../app/page';
import { siteConfig } from '../config/site';

describe('ITEM B: routes.ts path matcher (D1)', () => {
  it('returns true for exact /contact and valid /services/<slug> routes', () => {
    expect(shouldAllowTurnstile('/contact')).toBe(true);
    expect(shouldAllowTurnstile('/services/web-app-pentest')).toBe(true);
    expect(shouldAllowTurnstile('/services/a')).toBe(true);
  });

  it('fails closed and returns false for all invalid or non-form routes', () => {
    const invalidVectors = [
      '/contact/',
      '/contact//',
      '/%63ontact',
      '/CONTACT',
      '/services',
      '/services/',
      '/services/../contact',
      '/services/A',
      '/services/a/b',
      '/services/a/',
      '/services/INVALID_SLUG!',
      '/',
      '/company',
      '/resources',
      '',
      `/services/${'a'.repeat(200)}`,
    ];

    for (const vector of invalidVectors) {
      expect(
        shouldAllowTurnstile(vector),
        `Expected shouldAllowTurnstile("${vector}") to be false`,
      ).toBe(false);
    }
  });
});

describe('ITEM B: buildCsp allowTurnstile option (D2)', () => {
  const nonce = 'testNonce12345678==';

  it('adds challenges.cloudflare.com to script-src and frame-src when allowTurnstile is true', () => {
    const policy = buildCsp({
      nonce,
      isDev: false,
      apiOrigin: 'http://localhost:4000',
      allowTurnstile: true,
    });

    expect(policy).toContain('script-src');
    expect(policy).toContain('https://challenges.cloudflare.com');
    expect(policy).toContain('frame-src https://challenges.cloudflare.com');
    // Must NOT add to connect-src
    expect(policy).not.toMatch(/connect-src[^;]*challenges\.cloudflare\.com/);
    // Production must never contain unsafe-inline or unsafe-eval
    expect(policy).not.toContain('unsafe-inline');
    expect(policy).not.toContain('unsafe-eval');
  });

  it('does not include challenges.cloudflare.com or frame-src when allowTurnstile is false', () => {
    const policy = buildCsp({
      nonce,
      isDev: false,
      apiOrigin: 'http://localhost:4000',
      allowTurnstile: false,
    });

    expect(policy).not.toContain('challenges.cloudflare.com');
    expect(policy).not.toContain('frame-src');
  });
});

describe('ITEM B: proxy applies conditional Turnstile CSP by route (D2)', () => {
  it('applies Turnstile origins on /contact and /services/web-app-pentest', () => {
    const reqContact = new NextRequest('http://localhost:3000/contact');
    const resContact = proxy(reqContact);
    const cspContact = resContact.headers.get('Content-Security-Policy') || '';
    expect(cspContact).toContain('https://challenges.cloudflare.com');
    expect(cspContact).toContain('frame-src https://challenges.cloudflare.com');

    const reqService = new NextRequest('http://localhost:3000/services/web-app-pentest');
    const resService = proxy(reqService);
    const cspService = resService.headers.get('Content-Security-Policy') || '';
    expect(cspService).toContain('https://challenges.cloudflare.com');
  });

  it('does NOT apply Turnstile origins on root / or other routes', () => {
    const reqHome = new NextRequest('http://localhost:3000/');
    const resHome = proxy(reqHome);
    const cspHome = resHome.headers.get('Content-Security-Policy') || '';
    expect(cspHome).not.toContain('challenges.cloudflare.com');
  });
});

describe('ITEM B: Canonical metadata placement (D13.5)', () => {
  it('Root layout does NOT define alternates.canonical', () => {
    expect(layoutMetadata?.alternates?.canonical).toBeUndefined();
  });

  it('Home page defines alternates.canonical matching siteUrl', () => {
    expect(homeMetadata?.alternates?.canonical).toBe(siteConfig.siteUrl);
  });
});

describe('No inline styles check (CSP style-src compliance)', () => {
  it('fails if any file under apps/web/src contains "style={{"', () => {
    function scanDir(dir: string): string[] {
      const hits: string[] = [];
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== 'node_modules' && entry.name !== '.next' && entry.name !== 'tests') {
            hits.push(...scanDir(fullPath));
          }
        } else if (/\.(tsx|jsx|ts|js)$/.test(entry.name)) {
          const content = fs.readFileSync(fullPath, 'utf8');
          if (content.includes('style={{')) {
            // Explicit allowlist can only be added if justified in a comment; currently 0 allowed
            hits.push(path.relative(path.resolve(__dirname, '..', '..'), fullPath).replace(/\\/g, '/'));
          }
        }
      }
      return hits;
    }

    const srcDir = path.resolve(__dirname, '..');
    const hits = scanDir(srcDir);
    expect(hits).toEqual([]);
  });
});

