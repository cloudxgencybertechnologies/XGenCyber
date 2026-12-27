import { test, expect } from '@playwright/test';
import { seedDatabase, disconnectE2eDatabase } from '../support/seed.js';

test.describe('Products Portfolio E2E (M12-7)', () => {
  test.beforeAll(async () => {
    await seedDatabase();
  });

  test.afterAll(async () => {
    await disconnectE2eDatabase();
  });

  const setupCspAndGoto = async (page: import('@playwright/test').Page, path = '/products') => {
    await page.addInitScript(() => {
      (window as unknown as { __cspViolations: string[] }).__cspViolations = [];
      document.addEventListener('securitypolicyviolation', (e) => {
        (window as unknown as { __cspViolations: string[] }).__cspViolations.push(
          `${e.blockedURI} violated ${e.violatedDirective}`,
        );
      });
    });
    const res = await page.goto(path, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle');
    return res;
  };

  test('(1) Desktop 1440x900: renders all 15 products, search, chips, empty state, CTA prefill, and zero CSP violations', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const res = await setupCspAndGoto(page, '/products');
    expect(res?.status()).toBe(200);

    // Zero CSP violations
    const cspViolations = await page.evaluate(
      () => (window as unknown as { __cspViolations: string[] }).__cspViolations,
    );
    expect(cspViolations).toEqual([]);

    // Heading
    await expect(page.locator('h1')).toHaveText('AI + Cybersecurity Solutions');

    // Exactly 15 product cards rendered initially
    const productCards = page.locator('article');
    await expect(productCards).toHaveCount(15);

    // Search filtering: search "phishing" -> 1 match
    const searchInput = page.getByLabel('Search products');
    await searchInput.fill('phishing');
    await expect(page.locator('article')).toHaveCount(1);
    await expect(page.locator('article h2')).toHaveText('AI Phishing Detection System');

    // Clear search
    await searchInput.fill('');
    await expect(page.locator('article')).toHaveCount(15);

    // Filter chip: click "AI Security" -> 3 matches
    const aiChip = page.getByRole('button', { name: 'AI Security' });
    await aiChip.click();
    await expect(page.locator('article')).toHaveCount(3);

    // Search + Chip combination: search "cloud" while "AI Security" active -> 0 matches, empty state
    await searchInput.fill('cloud');
    await expect(page.locator('article')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: 'No products found' })).toBeVisible();

    // Click "Clear filters" button -> restores all 15
    const clearBtn = page.getByRole('button', { name: 'Clear filters' });
    await clearBtn.click();
    await expect(page.locator('article')).toHaveCount(15);

    // CTA navigation & prefill: click "Enquire about this product" on Password Audit Tool
    const passwordAuditCard = page.locator('article').filter({ hasText: 'Password Audit Tool' });
    const ctaLink = passwordAuditCard.getByRole('link', { name: /Enquire about this product/i });
    await ctaLink.click();

    await page.waitForURL(/\/contact\?product=password-audit-tool$/);
    expect(page.url()).toContain('/contact?product=password-audit-tool');

    // Verify textarea prefill
    const messageField = page.getByLabel(/message/i);
    await expect(messageField).toHaveValue("I'm interested in Password Audit Tool.");
  });

  test('(2) Mobile 360x740: responsive layout, no horizontal overflow, filter chips, and zero CSP violations', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const res = await setupCspAndGoto(page, '/products');
    expect(res?.status()).toBe(200);

    // Zero CSP violations
    const cspViolations = await page.evaluate(
      () => (window as unknown as { __cspViolations: string[] }).__cspViolations,
    );
    expect(cspViolations).toEqual([]);

    // Check no horizontal overflow
    const hasOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(hasOverflow).toBe(false);

    // Filter by Cloud Security on mobile
    const cloudChip = page.getByRole('button', { name: 'Cloud Security' });
    await cloudChip.click();
    await expect(page.locator('article')).toHaveCount(1);
    await expect(page.locator('article h2')).toHaveText('Cloud Security Analyzer');

    // Need a custom solution section visible
    await expect(page.getByRole('heading', { level: 2, name: 'Need a Custom Solution?' })).toBeVisible();
  });
});

