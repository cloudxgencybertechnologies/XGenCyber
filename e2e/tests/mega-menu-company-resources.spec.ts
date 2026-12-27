import { test, expect } from '@playwright/test';
import { seedDatabase, disconnectE2eDatabase } from '../support/seed.js';

test.describe('M12-1 ITEM F: Company & Resources Mega Menus E2E', () => {
  test.beforeAll(async () => {
    await seedDatabase();
  });

  test.afterAll(async () => {
    await disconnectE2eDatabase();
  });

  const setupCspAndGoto = async (page: import('@playwright/test').Page, path = '/') => {
    await page.addInitScript(() => {
      (window as unknown as { __cspViolations: string[] }).__cspViolations = [];
      document.addEventListener('securitypolicyviolation', (e) => {
        (window as unknown as { __cspViolations: string[] }).__cspViolations.push(
          `${e.blockedURI} violated ${e.violatedDirective}`
        );
      });
    });
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle');
  };

  test('(1) 1440x900 & 1024x768: both menus open on hover and click, 12 labels present, only one panel open at a time', async ({
    page,
  }) => {
    for (const size of [
      { width: 1440, height: 900 },
      { width: 1024, height: 768 },
    ]) {
      await page.setViewportSize(size);
      await setupCspAndGoto(page);

      const servicesBtn = page.locator('#services-menu-button');
      const companyBtn = page.locator('#company-menu-button');
      const resourcesBtn = page.locator('#resources-menu-button');

      const servicesPanel = page.locator('#services-mega-menu');
      const companyPanel = page.locator('#company-mega-menu');
      const resourcesPanel = page.locator('#resources-mega-menu');

      // Hover sequence: Services -> Company -> Resources leaves exactly one open panel
      await servicesBtn.hover();
      await expect(servicesPanel).toBeVisible();
      await expect(companyPanel).toBeHidden();
      await expect(resourcesPanel).toBeHidden();

      await companyBtn.hover();
      await expect(servicesPanel).toBeHidden();
      await expect(companyPanel).toBeVisible();
      await expect(resourcesPanel).toBeHidden();

      await resourcesBtn.hover();
      await expect(servicesPanel).toBeHidden();
      await expect(companyPanel).toBeHidden();
      await expect(resourcesPanel).toBeVisible();

      // Click to toggle on Company
      await page.mouse.move(0, 0); // un-hover
      await page.waitForTimeout(200);
      await expect(resourcesPanel).toBeHidden();

      await companyBtn.click();
      await expect(companyPanel).toBeVisible();
      await expect(companyBtn).toHaveAttribute('aria-expanded', 'true');
      await page.waitForTimeout(350);
      await companyBtn.click();
      await expect(companyPanel).toBeHidden();
      await expect(companyBtn).toHaveAttribute('aria-expanded', 'false');

      // Click to toggle on Resources
      await resourcesBtn.click();
      await expect(resourcesPanel).toBeVisible();
      await page.waitForTimeout(350);
      await resourcesBtn.click();
      await expect(resourcesPanel).toBeHidden();
    }

    // Verify all 12 labels across the two menus
    await setupCspAndGoto(page);
    const companyBtn = page.locator('#company-menu-button');
    const resourcesBtn = page.locator('#resources-menu-button');
    const companyPanel = page.locator('#company-mega-menu');
    const resourcesPanel = page.locator('#resources-mega-menu');

    await companyBtn.click();
    const companyLabels = [
      'Our Team',
      'Our Products',
      'Testimonials',
      'Gallery',
      'Career',
      'Internship',
    ];
    for (const label of companyLabels) {
      await expect(companyPanel.getByText(label, { exact: true })).toBeVisible();
    }

    await resourcesBtn.click();
    const resourcesLabels = [
      'Blog',
      'Cyber Security Resources',
      'Cyber Security Webinar',
      'Newsroom',
      'Discussion Forums',
      'Downloads',
    ];
    for (const label of resourcesLabels) {
      await expect(resourcesPanel.getByText(label, { exact: true })).toBeVisible();
    }
  });

  test('(2) Real links navigate, coming-soon items are non-links and non-focusable', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setupCspAndGoto(page);

    const companyBtn = page.locator('#company-menu-button');
    const companyPanel = page.locator('#company-mega-menu');

    // Coming-soon items are not links and not focusable
    await companyBtn.click();
    const comingSoonEntry = companyPanel.locator('[data-coming-soon="true"]').filter({ hasText: 'Gallery' });
    await expect(comingSoonEntry).toBeVisible();
    expect(await comingSoonEntry.evaluate((el) => el.tagName.toLowerCase())).toBe('div');
    expect(await comingSoonEntry.getAttribute('href')).toBeNull();
    expect(await comingSoonEntry.getAttribute('tabindex')).toBeNull();

    // Our Products is an active link now that products are published
    const ourProductsLink = companyPanel.getByRole('link', { name: /^Our Products/i });
    await expect(ourProductsLink).toBeVisible();
    expect(await ourProductsLink.getAttribute('href')).toBe('/products');

    // Navigate via Our Team -> /company#team and closes menu
    const ourTeamLink = companyPanel.getByRole('link', { name: /^Our Team/i });
    await ourTeamLink.click();
    await page.waitForURL(/\/company#team$/);
    expect(page.url()).toContain('/company#team');
    await expect(companyPanel).toBeHidden();

    // Navigate via Career -> /company#careers and closes menu
    await companyBtn.click();
    const careerLink = companyPanel.getByRole('link', { name: /^Career/i });
    await careerLink.click();
    await page.waitForURL(/\/company#careers$/);
    expect(page.url()).toContain('/company#careers');
    await expect(companyPanel).toBeHidden();

    // Navigate via Cyber Security Resources -> /resources with H1
    const resourcesBtn = page.locator('#resources-menu-button');
    const resourcesPanel = page.locator('#resources-mega-menu');
    await resourcesBtn.click();
    const csLink = resourcesPanel.getByRole('link', { name: /^Cyber Security Resources/i });
    await csLink.click();
    await page.waitForURL(/\/resources$/);
    await expect(page.locator('h1')).toBeVisible();
    await expect(resourcesPanel).toBeHidden();
  });

  test('(3) Keyboard navigation, Escape focus restore, outside click, no overflow, CSP clean', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await setupCspAndGoto(page);

    const companyBtn = page.locator('#company-menu-button');
    const companyPanel = page.locator('#company-mega-menu');
    const resourcesBtn = page.locator('#resources-menu-button');

    // Keyboard-only flow: Focus trigger, ArrowDown focuses first real link (Our Team)
    await companyBtn.focus();
    await page.keyboard.press('ArrowDown');
    await expect(companyPanel).toBeVisible();
    const activeText = await page.evaluate(() => document.activeElement?.textContent);
    expect(activeText).toContain('Our Team');

    // Escape closes and restores focus to Company trigger
    await page.keyboard.press('Escape');
    await expect(companyPanel).toBeHidden();
    await expect(companyBtn).toBeFocused();

    // Resources ArrowDown skips coming-soon Blog and focuses Cyber Security Resources
    await resourcesBtn.focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('#resources-mega-menu')).toBeVisible();
    const resActiveText = await page.evaluate(() => document.activeElement?.textContent);
    expect(resActiveText).toContain('Cyber Security Resources');

    // Escape restores focus to Resources trigger
    await page.keyboard.press('Escape');
    await expect(resourcesBtn).toBeFocused();

    // Outside click closes panel
    await companyBtn.click();
    await expect(companyPanel).toBeVisible();
    const panelBox = (await companyPanel.boundingBox())!;
    await page.mouse.click(10, panelBox.y + panelBox.height + 30);
    await expect(companyPanel).toBeHidden();

    // No horizontal overflow
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);

    // Zero CSP violations (excluding Turnstile eval feature detection probe if any)
    const violations = await page.evaluate(
      () =>
        ((window as unknown as { __cspViolations: string[] }).__cspViolations || []).filter(
          (v) => !v.includes('eval')
        )
    );
    expect(violations).toEqual([]);
  });

  for (const vp of [
    { name: 'tablet-768', width: 768, height: 1024 },
    { name: 'mobile-360', width: 360, height: 740 },
  ]) {
    test(`(4) ${vp.name} (${vp.width}x${vp.height}): mobile drawer 3 accordions, coming-soon not focusable, link closes drawer and unlocks scroll`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await setupCspAndGoto(page);

      // Open drawer
      const menuBtn = page.getByRole('button', { name: /open menu/i });
      await expect(menuBtn).toBeVisible();
      await menuBtn.click();

      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();

      // Three accordions exist
      const servicesAccBtn = dialog.locator('#mobile-services-button');
      const companyAccBtn = dialog.locator('#mobile-company-button');
      const resourcesAccBtn = dialog.locator('#mobile-resources-button');

      await expect(servicesAccBtn).toBeVisible();
      await expect(companyAccBtn).toBeVisible();
      await expect(resourcesAccBtn).toBeVisible();

      // Expand Company accordion
      await companyAccBtn.click();
      await expect(companyAccBtn).toHaveAttribute('aria-expanded', 'true');
      const companyPanel = dialog.locator('#mobile-company-panel');
      await expect(companyPanel).toBeVisible();

      // Coming-soon items are not focusable
      const focusableSelectors =
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
      const focusables = await dialog.locator(focusableSelectors).all();
      for (const el of focusables) {
        const comingSoonAttr = await el.getAttribute('data-coming-soon');
        expect(comingSoonAttr).toBeNull();
      }

      // Expand Resources accordion
      await resourcesAccBtn.click();
      await expect(resourcesAccBtn).toHaveAttribute('aria-expanded', 'true');
      const resourcesPanel = dialog.locator('#mobile-resources-panel');
      await expect(resourcesPanel).toBeVisible();
      await expect(resourcesPanel.getByText('Blog')).toBeVisible();

      // Real link in drawer closes drawer and unlocks scroll
      const ourTeamLink = companyPanel.getByRole('link', { name: 'Our Team' });
      await ourTeamLink.click();
      await page.waitForURL(/\/company#team$/);
      await expect(dialog).toBeHidden();

      const scrollUnlocked = await page.evaluate(() => document.body.style.overflow === '');
      expect(scrollUnlocked).toBe(true);
    });
  }
});
