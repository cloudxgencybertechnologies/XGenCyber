import { test, expect } from '@playwright/test';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { seedDatabase, disconnectE2eDatabase } from '../support/seed.js';
import { E2E_SECRETS, URLS } from '../support/constants.js';

const apiRequire = createRequire(resolve(process.cwd(), 'apps/api/src/server.ts'));
const models = apiRequire(resolve(process.cwd(), 'apps/api/dist/models/index.js'));

test.describe('M11-4 ITEM G: Mega Menu & Accessible Mobile Navigation E2E', () => {
  test.beforeEach(async () => {
    const seedResult = await seedDatabase();
    // Publish the seeded draft AI service so both security & AI categories render in the menu
    await models.Service.updateOne(
      { _id: seedResult.services.draftId },
      { status: 'published', publishedAt: new Date() }
    );
    // Invalidate Next.js cache so it re-fetches services including the newly published AI service
    const ts = Math.floor(Date.now() / 1000).toString();
    const body = JSON.stringify({ paths: ['/', '/services'] });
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
    try {
      await models.Service.updateMany(
        { slug: 'ai-model-red-teaming' },
        { status: 'draft', publishedAt: null }
      );
      const ts = Math.floor(Date.now() / 1000).toString();
      const body = JSON.stringify({ paths: ['/', '/services'] });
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
    } catch {
      // safe to ignore
    }
    await disconnectE2eDatabase();
  });

  test('(1) 1440x900: hover Services through gap stays open, link lands on real H1, Escape closes', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle');

    const trigger = page.locator('#services-menu-button');
    const panel = page.locator('#services-mega-menu');

    await expect(trigger).toBeVisible();
    await expect(panel).toBeHidden();

    // Hover trigger opens panel
    await trigger.hover();
    await expect(panel).toBeVisible();

    // Move pointer smoothly from trigger through the gap into panel
    const triggerBox = (await trigger.boundingBox())!;
    const panelBox = (await panel.boundingBox())!;

    // Start inside trigger
    await page.mouse.move(triggerBox.x + triggerBox.width / 2, triggerBox.y + triggerBox.height - 2);
    // Move across the gap into panel
    await page.mouse.move(triggerBox.x + triggerBox.width / 2, panelBox.y + 20, { steps: 5 });

    // Panel must stay open
    await expect(panel).toBeVisible();

    // Escape closes
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(trigger).toBeFocused();

    // Open via hover or click to navigate to a service link
    await trigger.hover();
    await expect(panel).toBeVisible();

    const serviceLink = panel.locator('a[href^="/services/"]').first();
    const href = (await serviceLink.getAttribute('href'))!;
    expect(href).toMatch(/^\/services\/[a-z0-9-]+$/);

    await Promise.all([
      page.waitForURL(new RegExp(href)),
      serviceLink.click(),
    ]);

    // Verify real H1 heading exists and is not an error page
    const h1 = page.locator('h1');
    await expect(h1).toBeVisible();
    const h1Text = await h1.innerText();
    expect(h1Text.toLowerCase()).not.toContain('error');
    expect(h1Text.toLowerCase()).not.toContain('404');
    expect(h1Text.toLowerCase()).not.toContain('not found');
  });

  test('(2) Keyboard only: Tab to Services, Enter opens, Tab reaches first link, Escape restores focus', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle');

    const trigger = page.locator('#services-menu-button');
    const panel = page.locator('#services-mega-menu');

    // Tab until Services button is focused
    let focusedId = '';
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press('Tab');
      focusedId = await page.evaluate(() => document.activeElement?.id || '');
      if (focusedId === 'services-menu-button') break;
    }
    expect(focusedId).toBe('services-menu-button');
    await expect(trigger).toBeFocused();

    // Enter opens
    await page.keyboard.press('Enter');
    await expect(panel).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');

    // Tab reaches the first link inside panel
    await page.keyboard.press('Tab');
    const firstLinkHref = await page.evaluate(() => document.activeElement?.getAttribute('href'));
    expect(firstLinkHref).toMatch(/^\/services/);

    // Escape closes and restores focus to the trigger
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(trigger).toBeFocused();
  });

  test('(3) 1024x768: panel bottom <= viewport height or scrollable, no horizontal overflow, zero CSP violations', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      (window as unknown as { __cspViolations: string[] }).__cspViolations = [];
      document.addEventListener('securitypolicyviolation', (e) => {
        (window as unknown as { __cspViolations: string[] }).__cspViolations.push(
          `${e.blockedURI} violated ${e.violatedDirective}`
        );
      });
    });

    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle');

    const trigger = page.locator('#services-menu-button');
    const panel = page.locator('#services-mega-menu');

    await trigger.hover();
    await expect(panel).toBeVisible();

    // Check panel height and scrollability
    const panelMetrics = await panel.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return {
        bottom: rect.bottom,
        isScrollable: el.scrollHeight > el.clientHeight,
        clientHeight: el.clientHeight,
        scrollHeight: el.scrollHeight,
      };
    });

    expect(
      panelMetrics.bottom <= 768 || panelMetrics.isScrollable,
      `Panel bottom (${panelMetrics.bottom}px) exceeds viewport (768px) and is not scrollable`
    ).toBe(true);

    // Check no horizontal overflow
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);

    // Check zero CSP violations
    const violations = await page.evaluate(
      () => (window as unknown as { __cspViolations: string[] }).__cspViolations || []
    );
    expect(violations).toEqual([]);
  });

  for (const vp of [
    { name: 'tablet-768', width: 768, height: 1024 },
    { name: 'mobile-360', width: 360, height: 740 },
  ]) {
    test(`(4) ${vp.name} (${vp.width}x${vp.height}): desktop trigger hidden, drawer opens, accordion expands, link navigates, Escape unlocks scroll`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle');

      // Desktop trigger is hidden
      await expect(page.locator('header .hidden.lg\\:flex #services-menu-button')).toBeHidden();

      // Open drawer
      const menuBtn = page.getByRole('button', { name: /open menu/i });
      await expect(menuBtn).toBeVisible();
      await menuBtn.click();

      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();

      // Body scroll locked
      const scrollLocked = await page.evaluate(() => document.body.style.overflow === 'hidden');
      expect(scrollLocked).toBe(true);

      // Accordion collapsed by default
      const accordionBtn = dialog.getByRole('button', { name: /services/i });
      await expect(accordionBtn).toBeVisible();
      await expect(accordionBtn).toHaveAttribute('aria-expanded', 'false');

      const accordionPanel = dialog.locator('#mobile-services-panel');
      await expect(accordionPanel).toBeHidden();

      // Expand accordion
      await accordionBtn.click();
      await expect(accordionBtn).toHaveAttribute('aria-expanded', 'true');
      await expect(accordionPanel).toBeVisible();

      // Category titles present
      await expect(accordionPanel.getByText('Cybersecurity Services')).toBeVisible();
      await expect(accordionPanel.getByText('AI Solutions')).toBeVisible();
      await expect(accordionPanel.getByRole('link', { name: /view all services/i })).toBeVisible();

      // Click a service link and verify navigation
      const firstSvcLink = accordionPanel.locator('a[href^="/services/"]').first();
      const href = (await firstSvcLink.getAttribute('href'))!;

      await Promise.all([
        page.waitForURL(new RegExp(href)),
        firstSvcLink.click(),
      ]);

      await expect(page.locator('h1')).toBeVisible();

      // Test Escape closes and unlocks scroll
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      await page.getByRole('button', { name: /open menu/i }).click();
      await expect(dialog).toBeVisible();

      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();

      const scrollUnlocked = await page.evaluate(() => document.body.style.overflow === '');
      expect(scrollUnlocked).toBe(true);
    });
  }
});
