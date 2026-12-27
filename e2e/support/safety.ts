import { expect, type Page, type Response } from '@playwright/test';

/**
 * Safety Monitor for Playwright E2E Tests (ITEM E)
 * Enforces:
 * 1. Zero console errors (allow-listed only: favicon 404, expected unauthenticated 401 on /auth/me, expected 404 on draft slugs)
 * 2. Zero network failures (except explicitly asserted 4xx responses)
 * 3. Strict admin index security headers per docs/ADMIN_HOSTING.md
 */
export interface SafetyMonitor {
  allowUrl: (urlSubstring: string) => void;
  allowConsoleMessage: (substring: string) => void;
  assertNoErrors: () => void;
}

export function attachSafetyMonitor(page: Page): SafetyMonitor {
  const consoleErrors: string[] = [];
  const networkFailures: string[] = [];
  const allowedUrlSubstrings: string[] = ['favicon.ico'];
  const allowedConsoleSubstrings: string[] = ['favicon.ico', 'favicon'];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      // Allow-list favicon 404s
      if (allowedConsoleSubstrings.some((allowed) => text.includes(allowed))) {
        return;
      }
      // Allow-list expected unauthenticated check (401 Unauthorized) when opening login page
      if (text.includes('status of 401 (Unauthorized)')) {
        return;
      }
      consoleErrors.push(text);
    }
  });

  page.on('requestfailed', (req) => {
    const url = req.url();
    if (allowedUrlSubstrings.some((allowed) => url.includes(allowed))) {
      return;
    }
    const errorText = req.failure()?.errorText || 'Failed';
    if (errorText === 'net::ERR_ABORTED') {
      return;
    }
    networkFailures.push(`${req.method()} ${url} - ${errorText}`);
  });

  page.on('response', (res) => {
    const status = res.status();
    const url = res.url();
    if (status >= 400) {
      if (allowedUrlSubstrings.some((allowed) => url.includes(allowed))) {
        return;
      }
      networkFailures.push(`${res.request().method()} ${url} returned HTTP ${status}`);
    }
  });

  return {
    allowUrl: (urlSubstring: string) => {
      allowedUrlSubstrings.push(urlSubstring);
    },
    allowConsoleMessage: (substring: string) => {
      allowedConsoleSubstrings.push(substring);
    },
    assertNoErrors: () => {
      expect(consoleErrors, `Unexpected console errors: ${consoleErrors.join('\n')}`).toEqual([]);
      expect(networkFailures, `Unexpected network failures: ${networkFailures.join('\n')}`).toEqual(
        [],
      );
    },
  };
}

/**
 * Asserts security headers on the admin application root per docs/ADMIN_HOSTING.md.
 * Applied by e2e/support/startAdmin.ts serving the built Vite admin assets.
 */
export function assertAdminHeaders(response: Response | null): void {
  if (!response) {
    throw new Error('Expected response to assert security headers, got null');
  }
  const headers = response.headers();
  expect(headers['x-robots-tag']).toBe('noindex, nofollow');
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('no-referrer');
  expect(headers['permissions-policy']).toContain('camera=()');
  expect(headers['strict-transport-security']).toContain('max-age=63072000');
  expect(headers['cross-origin-opener-policy']).toBe('same-origin');
  expect(headers['cross-origin-resource-policy']).toBe('same-origin');
  expect(headers['content-security-policy']).toContain("default-src 'none'");
}
