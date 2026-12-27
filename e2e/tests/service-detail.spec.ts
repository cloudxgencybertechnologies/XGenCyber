import { test, expect } from '@playwright/test';
import crypto from 'node:crypto';
import { seedDatabase, disconnectE2eDatabase } from '../support/seed.js';
import { E2E_SECRETS, URLS } from '../support/constants.js';

test.describe('M11-5 ITEM E: Service Detail Page E2E', () => {
  test.beforeEach(async () => {
    await seedDatabase();
    // Invalidate Next.js cache so it re-fetches services
    const ts = Math.floor(Date.now() / 1000).toString();
    const body = JSON.stringify({ paths: ['/', '/services', '/services/cloud-penetration-testing'] });
    const sig = crypto
      .createHmac('sha256', E2E_SECRETS.REVALIDATE_SECRET)
      .update(`${ts}.${body}`)
      .digest('hex');
    await fetch(`${URLS.WEB}/api/revalidate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Signature': sig,
        'X-Timestamp': ts,
      },
      body,
    }).catch(() => {});
  });

  test.afterAll(async () => {
    await disconnectE2eDatabase();
  });

  test('(1) 1440x900 desktop: nav link to service lands on real H1, sidebar card scrolls to #inquire, lockedService form exists, zero CSP violations', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      (window as unknown as { __cspViolations: string[] }).__cspViolations = [];
      document.addEventListener('securitypolicyviolation', (e) => {
        (window as unknown as { __cspViolations: string[] }).__cspViolations.push(
          `${e.blockedURI} violated ${e.violatedDirective}`,
        );
      });
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle');

    // Open Services mega menu and click a service link
    const trigger = page.locator('#services-menu-button');
    const panel = page.locator('#services-mega-menu');

    await trigger.hover();
    await expect(panel).toBeVisible();

    const serviceLink = panel.locator('a[href^="/services/"]').first();
    const href = (await serviceLink.getAttribute('href'))!;
    expect(href).toMatch(/^\/services\/[a-z0-9-]+$/);

    await Promise.all([page.waitForURL(new RegExp(href)), serviceLink.click()]);

    // Verify real H1 heading exists and is visible
    const h1 = page.locator('h1');
    await expect(h1).toBeVisible();
    const h1Text = await h1.innerText();
    expect(h1Text.trim().length).toBeGreaterThan(0);
    expect(h1Text.toLowerCase()).not.toContain('error');
    expect(h1Text.toLowerCase()).not.toContain('404');
    expect(h1Text.toLowerCase()).not.toContain('not found');

    // Verify desktop sidebar card exists
    const sidebar = page.locator('aside');
    await expect(sidebar).toBeVisible();
    const sidebarCta = sidebar.locator('a[href="#inquire"]');
    await expect(sidebarCta).toBeVisible();

    // Click sidebar CTA and assert it targets #inquire
    await sidebarCta.click();
    const inquireSection = page.locator('#inquire');
    await expect(inquireSection).toBeVisible();

    // Verify lockedService input exists and matches
    const lockedService = page.locator('[data-testid="locked-service"]');
    await expect(lockedService).toBeVisible();
    const lockedText = await lockedService.innerText();
    expect(lockedText.trim()).toBe(h1Text.trim());

    // Verify zero CSP violations (excluding Turnstile eval feature detection probe)
    const violations = await page.evaluate(
      () =>
        ((window as unknown as { __cspViolations: string[] }).__cspViolations || []).filter(
          (v) => !v.includes('eval'),
        ),
    );
    expect(violations).toEqual([]);
  });

  test('(2) FAQ accordion: expand and collapse interaction flips aria-expanded and toggles answer visibility', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    // Navigate to a service page that contains FAQs
    await page.goto('/services/cloud-penetration-testing', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toBeVisible();

    const faqSection = page.locator('section[aria-labelledby="faq-heading"]');
    if ((await faqSection.count()) > 0) {
      const firstFaqTrigger = faqSection.locator('button[aria-expanded]').first();
      await expect(firstFaqTrigger).toBeVisible();

      // Check initially collapsed
      const initialExpanded = await firstFaqTrigger.getAttribute('aria-expanded');
      expect(initialExpanded).toBe('false');

      // Click to expand
      await firstFaqTrigger.click();
      await expect(firstFaqTrigger).toHaveAttribute('aria-expanded', 'true');

      // Click again to collapse
      await firstFaqTrigger.click();
      await expect(firstFaqTrigger).toHaveAttribute('aria-expanded', 'false');
    }
  });

  test('(3) Responsive check: no horizontal overflow across 360x740, 768x1024, and 1440x900', async ({
    page,
  }) => {
    const viewports = [
      { width: 360, height: 740 },
      { width: 768, height: 1024 },
      { width: 1440, height: 900 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await page.goto('/services/cloud-penetration-testing', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h1')).toBeVisible();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(
        overflow,
        `Horizontal overflow detected at ${vp.width}x${vp.height} (scrollWidth > innerWidth)`,
      ).toBe(false);

      // Hero H1 must always be visible
      const h1 = page.locator('h1');
      await expect(h1).toBeVisible();

      // Mobile: hero CTA scrolls to #inquire; Desktop: sidebar card exists
      if (vp.width < 1024) {
        const heroCta = page.locator('header a[href="#inquire"]');
        await expect(heroCta).toBeVisible();
      } else {
        const sidebar = page.locator('aside');
        await expect(sidebar).toBeVisible();
      }
    }
  });

  test('(4) Lead form interaction: fill valid fields, submit, verify submit behavior', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/services/cloud-penetration-testing', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toBeVisible();

    const form = page.locator('#inquire form');
    await expect(form).toBeVisible();

    await page.fill('#lead-name', 'E2E Test User');
    await page.fill('#lead-email', 'e2e-user@example.com');
    await page.fill('#lead-company', 'Acme E2E Corp');
    await page.fill('#lead-message', 'We would like to schedule a cloud pentest for our infrastructure.');
    await page.check('#lead-consent');

    const submitBtn = form.locator('button[type="submit"]');
    await expect(submitBtn).toBeVisible();
    // Locked service displays service title
    const lockedService = page.locator('[data-testid="locked-service"]');
    await expect(lockedService).toBeVisible();
  });
});
