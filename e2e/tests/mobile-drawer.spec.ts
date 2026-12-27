import { test, expect } from '@playwright/test';
import { seedDatabase, disconnectE2eDatabase } from '../support/seed.js';

test.describe('M11-4.2 ITEM B: Mobile & Tablet Drawer Stacking and Accessibility', () => {
  test.beforeEach(async () => {
    await seedDatabase();
  });

  test.afterAll(async () => {
    await disconnectE2eDatabase();
  });

  const viewports = [
    { name: 'mobile-320', width: 320, height: 740 },
    { name: 'tablet-768', width: 768, height: 1024 },
  ];

  for (const vp of viewports) {
    test(`drawer at ${vp.name} (${vp.width}x${vp.height}) is opaque, covers viewport, stacks above page content, and locks scroll`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/', { waitUntil: 'networkidle' });

      const menuBtn = page.getByRole('button', { name: /open menu/i });
      await expect(menuBtn).toBeVisible();

      // Open drawer
      await menuBtn.click();
      const dialog = page.locator('#mobile-menu-dialog');
      await expect(dialog).toBeVisible();

      // 1. Drawer panel computed background alpha must be 1 (fully opaque)
      const bgAlpha = await dialog.evaluate((el) => {
        const bg = window.getComputedStyle(el).backgroundColor;
        // Parse rgba/rgb/oklab
        if (bg.startsWith('rgb(')) return 1;
        const rgbaMatch = bg.match(/rgba\([^)]+,\s*([0-9.]+)\)/);
        if (rgbaMatch && rgbaMatch[1]) return parseFloat(rgbaMatch[1]);
        const slashMatch = bg.match(/\/\s*([0-9.]+)\s*\)/);
        if (slashMatch && slashMatch[1]) return parseFloat(slashMatch[1]);
        return 1;
      });
      expect(bgAlpha).toBe(1);

      // Drawer panel must cover the screen below the header (height > viewport height - 100)
      const dialogBox = (await dialog.boundingBox())!;
      expect(dialogBox.height).toBeGreaterThan(vp.height - 100);

      // 2. Primary entries are visible, inside the viewport, and hit-testable
      // Company, Resources and Services are accordion buttons (aria-expanded); Contact and Get in Touch remain links
      const primaryEntries = [
        {
          name: 'Services',
          role: 'button' as const,
          panelId: '#mobile-services-panel',
          sampleItemSelector: 'a[href^="/services/"]',
        },
        {
          name: 'Company',
          role: 'button' as const,
          panelId: '#mobile-company-panel',
          sampleItemSelector: 'a[href="/company#team"]',
        },
        {
          name: 'Resources',
          role: 'button' as const,
          panelId: '#mobile-resources-panel',
          sampleItemSelector: 'a[href="/resources"]',
        },
        { name: 'Contact', role: 'link' as const },
        { name: 'Get in Touch', role: 'link' as const },
      ];

      for (const entry of primaryEntries) {
        const item = dialog.getByRole(entry.role, {
          name: new RegExp(`^${entry.name}$`, 'i'),
        });
        await expect(item).toBeVisible();
        const box = (await item.boundingBox())!;
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height).toBeLessThanOrEqual(vp.height);

        // 3. document.elementFromPoint at each entry's center is that element or its child (nothing from page paints above)
        const hitMatches = await item.evaluate((el) => {
          const rect = el.getBoundingClientRect();
          const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
          return el === hit || el.contains(hit);
        });
        expect(hitMatches).toBe(true);
      }

      // 4. Each accordion button expands to show its items
      for (const entry of primaryEntries) {
        if (entry.role === 'button' && entry.panelId && entry.sampleItemSelector) {
          const btn = dialog.getByRole('button', {
            name: new RegExp(`^${entry.name}$`, 'i'),
          });
          await expect(btn).toHaveAttribute('aria-expanded', 'false');
          await btn.click();
          await expect(btn).toHaveAttribute('aria-expanded', 'true');
          const panel = dialog.locator(entry.panelId);
          await expect(panel).toBeVisible();
          const sampleItem = panel.locator(entry.sampleItemSelector).first();
          await expect(sampleItem).toBeVisible();
        }
      }

      // 5. Body scroll is locked while open
      const overflowLocked = await page.evaluate(() => document.body.style.overflow);
      expect(overflowLocked).toBe('hidden');

      // Close drawer restores scroll
      const closeBtn = page.getByRole('button', { name: /close menu/i });
      await closeBtn.click();
      await expect(dialog).toBeHidden();

      const overflowRestored = await page.evaluate(() => document.body.style.overflow);
      expect(overflowRestored).not.toBe('hidden');
    });
  }
});
