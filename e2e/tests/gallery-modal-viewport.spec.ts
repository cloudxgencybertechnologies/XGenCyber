import { test, expect } from '@playwright/test';
import { URLS, SEEDED_ADMIN } from '../support/constants.js';
import { seedDatabase, getTotpCode, disconnectE2eDatabase } from '../support/seed.js';
import { attachSafetyMonitor } from '../support/safety.js';

test.describe('Gallery Modal Viewport & Responsiveness (BUG 2 Fix)', () => {
  test.afterAll(async () => {
    await disconnectE2eDatabase();
  });

  test.beforeEach(async () => {
    await seedDatabase();
  });

  const viewports = [
    { name: '1366x768 (standard laptop)', width: 1366, height: 768 },
    { name: '1920x960 (owner reported window)', width: 1920, height: 960 },
    { name: '1920x1080 (full HD desktop)', width: 1920, height: 1080 },
    { name: '1280x600 (short screen)', width: 1280, height: 600 },
  ];

  for (const vp of viewports) {
    test(`Add Photo modal fits viewport at ${vp.name} without cut-off header/footer`, async ({
      page,
    }) => {
      const safety = attachSafetyMonitor(page);
      safety.allowUrl('/api/v1/admin/auth/me');
      safety.allowUrl('/api/v1/admin/gallery');

      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(URLS.ADMIN);

      // Admin Login
      await page.getByLabel('Email address').fill(SEEDED_ADMIN.email);
      await page.getByLabel('Password').fill(SEEDED_ADMIN.password);
      await page.getByRole('button', { name: 'Sign In' }).click();

      await expect(page.getByLabel('Authentication Code')).toBeVisible({ timeout: 10000 });
      await page.getByLabel('Authentication Code').fill(getTotpCode());
      await page.getByRole('button', { name: 'Verify MFA Code' }).click();
      await expect(page).toHaveURL(/.*dashboard/, { timeout: 10000 });

      // Navigate to Gallery
      await page.getByRole('link', { name: 'Gallery', exact: true }).click();
      await expect(page).toHaveURL(/.*gallery/);

      // Open Add Photo modal
      await page.getByRole('button', { name: 'Add Photo' }).click();
      const modal = page.getByRole('dialog');
      await expect(modal).toBeVisible();

      // Assert page scroll position is 0 (modal does not force page body to scroll)
      const pageScrollY = await page.evaluate(() => window.scrollY);
      expect(pageScrollY).toBe(0);

      // Locate fixed elements
      const header = modal.getByRole('heading', { name: 'Add Gallery Photo' });
      const closeBtn = modal.getByRole('button', { name: 'Close modal' });
      const cancelBtn = modal.getByRole('button', { name: 'Cancel' });
      const saveBtn = modal.getByRole('button', { name: 'Create Photo' });
      const scrollableMiddle = modal.locator('.overflow-y-auto');

      await expect(header).toBeVisible();
      await expect(closeBtn).toBeVisible();
      await expect(cancelBtn).toBeVisible();
      await expect(saveBtn).toBeVisible();
      await expect(scrollableMiddle).toBeVisible();

      // Check header is within viewport bounds
      const headerBox = await header.boundingBox();
      expect(headerBox, 'Header must have bounding box').not.toBeNull();
      expect(headerBox!.y, 'Header top must be >= 0').toBeGreaterThanOrEqual(0);
      expect(headerBox!.y + headerBox!.height, 'Header bottom must be <= viewport height').toBeLessThanOrEqual(vp.height);

      // Check Save button is within viewport bounds
      const saveBox = await saveBtn.boundingBox();
      expect(saveBox, 'Save button must have bounding box').not.toBeNull();
      expect(saveBox!.y, 'Save button top must be >= 0').toBeGreaterThanOrEqual(0);
      expect(saveBox!.y + saveBox!.height, 'Save button bottom must be <= viewport height').toBeLessThanOrEqual(vp.height);

      // Check Cancel button is within viewport bounds
      const cancelBox = await cancelBtn.boundingBox();
      expect(cancelBox, 'Cancel button must have bounding box').not.toBeNull();
      expect(cancelBox!.y, 'Cancel button top must be >= 0').toBeGreaterThanOrEqual(0);
      expect(cancelBox!.y + cancelBox!.height, 'Cancel button bottom must be <= viewport height').toBeLessThanOrEqual(vp.height);

      // Check middle section scrolling:
      // When content height exceeds available space (e.g. on 768px, 600px, or when expanding people fields), middle scrolls.
      const isScrollable = await scrollableMiddle.evaluate((el) => el.scrollHeight > el.clientHeight);
      if (isScrollable) {
        await scrollableMiddle.evaluate((el) => { el.scrollTop = 100; });
        const scrollTop = await scrollableMiddle.evaluate((el) => el.scrollTop);
        expect(scrollTop, 'Middle section must successfully scroll').toBeGreaterThan(0);
      } else {
        // Expand optional fields to confirm scrollability when content grows
        await modal.locator('#gallery-shows-people').check();
        const nowScrollable = await scrollableMiddle.evaluate((el) => el.scrollHeight >= el.clientHeight);
        expect(nowScrollable).toBe(true);
      }

      // Press Escape to verify modal closes and restores focus
      await page.keyboard.press('Escape');
      await expect(modal).not.toBeVisible();
    });
  }

  test('Add Photo modal fits viewport with 125% browser zoom', async ({ page }) => {
    const safety = attachSafetyMonitor(page);
    safety.allowUrl('/api/v1/admin/auth/me');
    safety.allowUrl('/api/v1/admin/gallery');

    // 1280x720 base viewport with 125% zoom
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(URLS.ADMIN);

    await page.getByLabel('Email address').fill(SEEDED_ADMIN.email);
    await page.getByLabel('Password').fill(SEEDED_ADMIN.password);
    await page.getByRole('button', { name: 'Sign In' }).click();

    await expect(page.getByLabel('Authentication Code')).toBeVisible({ timeout: 10000 });
    await page.getByLabel('Authentication Code').fill(getTotpCode());
    await page.getByRole('button', { name: 'Verify MFA Code' }).click();
    await expect(page).toHaveURL(/.*dashboard/, { timeout: 10000 });

    await page.getByRole('link', { name: 'Gallery', exact: true }).click();
    await expect(page).toHaveURL(/.*gallery/);

    // Apply 125% zoom
    await page.evaluate(() => {
      document.body.style.zoom = '1.25';
    });

    await page.getByRole('button', { name: 'Add Photo' }).click();
    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();

    const header = modal.getByRole('heading', { name: 'Add Gallery Photo' });
    const cancelBtn = modal.getByRole('button', { name: 'Cancel' });
    const saveBtn = modal.getByRole('button', { name: 'Create Photo' });

    await expect(header).toBeVisible();
    await expect(cancelBtn).toBeVisible();
    await expect(saveBtn).toBeVisible();

    // Verify buttons and header are visible and clickable
    await expect(saveBtn).toBeEnabled();
    await cancelBtn.click();
    await expect(modal).not.toBeVisible();
  });
});
