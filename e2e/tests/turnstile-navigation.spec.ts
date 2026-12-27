import { test, expect } from '@playwright/test';
import { seedDatabase, disconnectE2eDatabase } from '../support/seed.js';

test.describe('Turnstile Client-Side Navigation Verification @internet', () => {
  test.beforeAll(async () => {
    try {
      const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/api.js', {
        method: 'HEAD',
        signal: AbortSignal.timeout(4000),
      });
      if (res.status >= 400) {
        test.skip(true, 'challenges.cloudflare.com is unreachable (offline environment)');
      }
    } catch {
      test.skip(true, 'challenges.cloudflare.com is unreachable (offline environment)');
    }
  });

  test.beforeEach(async () => {
    await seedDatabase();
  });

  test.afterAll(async () => {
    await disconnectE2eDatabase();
  });

  test('navigating from / to /contact via client-side link preserves Turnstile iframe and violates no CSP', async ({
    page,
  }) => {
    const consoleCspErrors: string[] = [];
    page.on('console', (msg) => {
      if (
        msg.type() === 'error' &&
        (msg.text().includes('Content Security Policy') || msg.text().includes('challenges.cloudflare.com'))
      ) {
        consoleCspErrors.push(msg.text());
      }
    });

    // Track securitypolicyviolation events in window.__csp
    await page.addInitScript(() => {
      (window as unknown as { __csp: Array<{ blockedURI: string; violatedDirective: string }> }).__csp = [];
      document.addEventListener('securitypolicyviolation', (e) => {
        (window as unknown as { __csp: Array<{ blockedURI: string; violatedDirective: string }> }).__csp.push({
          blockedURI: e.blockedURI,
          violatedDirective: e.violatedDirective,
        });
      });
    });

    // 1. Goto home page ("/") where Turnstile is NOT allowed in document CSP
    await page.goto('/');
    await expect(page.locator('h1')).toBeVisible();

    // 2. Click visible Contact CTA link in header (triggers client-side navigation to /contact)
    const contactLink = page.locator('header').getByRole('link', { name: 'Get in Touch' });
    await expect(contactLink).toBeVisible();
    await contactLink.click();

    // 3. Wait for contact page and form
    await expect(page).toHaveURL(/\/contact/);
    await expect(page.locator('form')).toBeVisible();

    // 4. Assert Turnstile reaches success state
    await expect(page.getByText('Security verification complete.')).toBeVisible({ timeout: 20000 });
    await expect(
      page.locator('input[name="cf-turnstile-response"], iframe[src*="challenges.cloudflare.com"]').first(),
    ).toBeAttached({ timeout: 20000 });

    // 5. Assert no securitypolicyviolation event occurred for challenges.cloudflare.com
    const finalViolations = await page.evaluate(
      () => (window as unknown as { __csp: Array<{ blockedURI: string; violatedDirective: string }> }).__csp,
    );
    const turnstileViolations = finalViolations.filter((v) =>
      v.blockedURI.includes('challenges.cloudflare.com'),
    );
    expect(turnstileViolations).toEqual([]);
    expect(consoleCspErrors).toEqual([]);
  });

  test('navigating from /services to /services/<slug> via service card preserves Turnstile iframe and violates no CSP', async ({
    page,
  }) => {
    const consoleCspErrors: string[] = [];
    page.on('console', (msg) => {
      if (
        msg.type() === 'error' &&
        (msg.text().includes('Content Security Policy') || msg.text().includes('challenges.cloudflare.com'))
      ) {
        consoleCspErrors.push(msg.text());
      }
    });

    // Track securitypolicyviolation events in window.__csp
    await page.addInitScript(() => {
      (window as unknown as { __csp: Array<{ blockedURI: string; violatedDirective: string }> }).__csp = [];
      document.addEventListener('securitypolicyviolation', (e) => {
        (window as unknown as { __csp: Array<{ blockedURI: string; violatedDirective: string }> }).__csp.push({
          blockedURI: e.blockedURI,
          violatedDirective: e.violatedDirective,
        });
      });
    });

    // 1. Goto /services list page where Turnstile is NOT allowed in document CSP
    await page.goto('/services');
    await expect(page.locator('h1')).toBeVisible();

    // 2. Click service card link to /services/cloud-penetration-testing (scoped to main)
    const serviceCardLink = page.locator('main a[href*="/services/cloud-penetration-testing"]').first();
    await serviceCardLink.click();

    // 3. Wait for service detail page and lead form
    await expect(page).toHaveURL(/\/services\/cloud-penetration-testing/);
    await expect(page.locator('form')).toBeVisible();

    // 4. Assert Turnstile reaches success state
    await expect(page.getByText('Security verification complete.')).toBeVisible({ timeout: 20000 });
    await expect(
      page.locator('input[name="cf-turnstile-response"], iframe[src*="challenges.cloudflare.com"]').first(),
    ).toBeAttached({ timeout: 20000 });

    // 5. Assert no securitypolicyviolation event occurred for challenges.cloudflare.com
    const finalViolations = await page.evaluate(
      () => (window as unknown as { __csp: Array<{ blockedURI: string; violatedDirective: string }> }).__csp,
    );
    const turnstileViolations = finalViolations.filter((v) =>
      v.blockedURI.includes('challenges.cloudflare.com'),
    );
    expect(turnstileViolations).toEqual([]);
    expect(consoleCspErrors).toEqual([]);
  });
});
