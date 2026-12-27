import { test, expect } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { URLS, SEEDED_ADMIN } from '../support/constants.js';
import { seedDatabase, getTotpCode, disconnectE2eDatabase } from '../support/seed.js';
import { attachSafetyMonitor, assertAdminHeaders } from '../support/safety.js';

function createSyntheticJpeg(width = 400, height = 300): Buffer {
  const parts: Buffer[] = [Buffer.from([0xff, 0xd8])];
  const jfifData = Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0');
  const jfifLen = Buffer.alloc(2);
  jfifLen.writeUInt16BE(jfifData.length + 2, 0);
  parts.push(Buffer.from([0xff, 0xe0]), jfifLen, jfifData);
  const sof = Buffer.alloc(15);
  sof[0] = 8;
  sof.writeUInt16BE(height, 1);
  sof.writeUInt16BE(width, 3);
  sof[5] = 3;
  const sofLen = Buffer.alloc(2);
  sofLen.writeUInt16BE(17, 0);
  parts.push(Buffer.from([0xff, 0xc0]), sofLen, sof);
  parts.push(Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]));
  parts.push(Buffer.from([0x00, 0xff, 0xd9]));
  return Buffer.concat(parts);
}

test.describe('Admin-Managed Gallery Lifecycle (M12-9)', () => {
  const tempPhotoPath = path.resolve(process.cwd(), 'temp-e2e-photo.jpg');

  test.beforeAll(async () => {
    fs.writeFileSync(tempPhotoPath, createSyntheticJpeg(800, 600));
  });

  test.afterAll(async () => {
    if (fs.existsSync(tempPhotoPath)) {
      fs.unlinkSync(tempPhotoPath);
    }
    await disconnectE2eDatabase();
  });

  test.beforeEach(async () => {
    await seedDatabase();
  });

  test('admin creates photo, tests consent validation, publishes, tests lightbox, and deletes', async ({
    page,
  }) => {
    const safety = attachSafetyMonitor(page);
    safety.allowUrl('/api/v1/admin/auth/me');
    safety.allowUrl('/api/v1/admin/gallery');

    // 0. Initial public empty state & Company menu check (1440 and 360 viewports)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/gallery');
    await expect(page.getByRole('heading', { level: 1, name: 'Gallery' })).toBeVisible();
    await expect(page.getByText('No gallery items available yet')).toBeVisible();

    // Check Company menu: Gallery should be "Coming soon" while empty
    await page.locator('#company-menu-button').click();
    const companyPanel = page.locator('#company-mega-menu');
    await expect(companyPanel).toBeVisible();
    const comingSoonGallery = companyPanel.locator('[data-coming-soon="true"]', {
      hasText: 'Gallery',
    });
    await expect(comingSoonGallery).toBeVisible();
    await expect(comingSoonGallery.getByText('Coming soon')).toBeVisible();

    // Check 360 viewport for empty state
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/gallery');
    await expect(page.getByRole('heading', { level: 1, name: 'Gallery' })).toBeVisible();
    const overflow360 = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow360, 'Expected no horizontal overflow on mobile').toBe(false);

    // 1. Admin login with MFA
    await page.setViewportSize({ width: 1440, height: 900 });
    const adminIndexResponse = await page.goto(URLS.ADMIN);
    assertAdminHeaders(adminIndexResponse);

    await page.getByLabel('Email address').fill(SEEDED_ADMIN.email);
    await page.getByLabel('Password').fill(SEEDED_ADMIN.password);
    await page.getByRole('button', { name: 'Sign In' }).click();

    await expect(page.getByLabel('Authentication Code')).toBeVisible({ timeout: 10000 });
    const totpCode = getTotpCode();
    await page.getByLabel('Authentication Code').fill(totpCode);
    await page.getByRole('button', { name: 'Verify MFA Code' }).click();
    await expect(page).toHaveURL(/.*dashboard/, { timeout: 10000 });

    // 2. Navigate to Gallery management
    await page.getByRole('link', { name: 'Gallery', exact: true }).click();
    await expect(page).toHaveURL(/.*gallery/);
    await expect(page.getByRole('heading', { name: 'Gallery Management', exact: true })).toBeVisible();

    // 3. Create Photo Item
    await page.getByRole('button', { name: 'Add Photo' }).click();
    const createModal = page.getByRole('dialog');
    await expect(createModal.getByRole('heading', { name: 'Add Gallery Photo' })).toBeVisible();

    await createModal.locator('#gallery-title').fill('Annual Cybersecurity Summit');
    await createModal.locator('#gallery-caption').fill('Keynote address on next-gen threat intelligence');
    await createModal.locator('#gallery-altText').fill('Keynote speaker presenting cybersecurity architecture');
    await createModal.locator('#gallery-category').selectOption('company-events');
    await createModal.locator('#gallery-date').fill('2026-06-15');

    // Attach Photo File
    await createModal.locator('#gallery-file-input').setInputFiles(tempPhotoPath);

    // Check showsIdentifiablePeople but leave permissionConfirmed unchecked
    await createModal.locator('#gallery-shows-people').check();
    await expect(createModal.locator('#gallery-people-confirmed')).toBeVisible();

    await createModal.getByRole('button', { name: 'Create Photo' }).click();
    await expect(createModal).not.toBeVisible();

    // Verify row appears in Draft status
    const row = page.getByRole('row', { name: /Annual Cybersecurity Summit/i });
    await expect(row).toBeVisible();
    await expect(row.getByText('Draft')).toBeVisible();

    // 4. Test publish refusal when consent not confirmed
    await row.getByRole('button', { name: 'Publish' }).click();
    await expect(page.getByText(/Cannot publish:.*permission/i)).toBeVisible();

    // 5. Edit to confirm written consent & add permission note
    await row.getByRole('button', { name: 'Edit' }).click();
    const editModal = page.getByRole('dialog');
    await expect(editModal.getByRole('heading', { name: 'Edit Gallery Photo' })).toBeVisible();
    await editModal.locator('#gallery-people-confirmed').check();
    await editModal
      .locator('#gallery-permissionNote')
      .fill('Internal consent form signed at Summit registration (Ref #2026-SUM-01)');
    await editModal.getByRole('button', { name: 'Save Changes' }).click();
    await expect(editModal).not.toBeVisible();

    // 6. Publish item
    await row.getByRole('button', { name: 'Publish' }).click();
    const publishDialog = page.getByRole('dialog');
    await expect(publishDialog).toBeVisible();
    await publishDialog.getByRole('button', { name: 'Publish' }).click();
    await expect(publishDialog).not.toBeVisible();
    await expect(row.getByText('Published')).toBeVisible();

    // 7. Public site verification on /gallery
    await expect
      .poll(
        async () => {
          await page.goto('/gallery');
          return page.getByText('Annual Cybersecurity Summit').isVisible();
        },
        {
          message: 'Expected published photo on /gallery after revalidation',
          timeout: 15000,
          intervals: [500, 1000, 2000],
        },
      )
      .toBe(true);

    // Verify internal consent note is NEVER exposed in public page HTML
    const pageHtml = await page.content();
    expect(pageHtml).not.toContain('Ref #2026-SUM-01');
    expect(pageHtml).not.toContain('Internal consent form');

    // Company menu active link
    await page.locator('#company-menu-button').click();
    await expect(companyPanel).toBeVisible();
    const activeGalleryLink = companyPanel.locator('a[href="/gallery"]', {
      hasText: 'Gallery',
    });
    await expect(activeGalleryLink).toBeVisible();

    // 8. Test Lightbox accessibility & keyboard navigation
    const photoCard = page.getByRole('button', { name: /View photo: Annual Cybersecurity Summit/i });
    await expect(photoCard).toBeVisible();
    await photoCard.click();

    const lightbox = page.getByRole('dialog');
    await expect(lightbox).toBeVisible();
    await expect(lightbox).toHaveAttribute('aria-modal', 'true');
    await expect(lightbox.getByText('Photo 1 of 1')).toBeVisible();
    await expect(
      lightbox.getByRole('heading', { level: 2, name: 'Annual Cybersecurity Summit' }),
    ).toBeVisible();
    await expect(lightbox.getByText('Keynote address on next-gen threat intelligence')).toBeVisible();

    // Press Escape to close lightbox and check focus returns
    await page.keyboard.press('Escape');
    await expect(lightbox).not.toBeVisible();
    await expect(photoCard).toBeFocused();

    // 9. Test category filter tabs without full page reload
    const eventsTab = page.getByRole('tab', { name: 'Company Events' });
    await expect(eventsTab).toBeVisible();
    await eventsTab.click();
    await expect(page.getByText('Annual Cybersecurity Summit')).toBeVisible();

    // 10. Check responsive layout at 360 viewport
    await page.setViewportSize({ width: 360, height: 740 });
    const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(mobileOverflow, 'Expected no horizontal overflow on mobile with content').toBe(false);

    // 11. Admin unpublishes item
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${URLS.ADMIN}/gallery`);
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: 'Unpublish' }).click();
    const unpublishDialog = page.getByRole('dialog');
    await expect(unpublishDialog).toBeVisible();
    await unpublishDialog.getByRole('button', { name: 'Unpublish' }).click();
    await expect(unpublishDialog).not.toBeVisible();
    await expect(row.getByText('Draft')).toBeVisible();

    // 12. Public site returns to empty state
    await expect
      .poll(
        async () => {
          await page.goto('/gallery');
          return page.getByText('No gallery items available yet').isVisible();
        },
        {
          message: 'Expected /gallery to show empty state after unpublishing',
          timeout: 15000,
          intervals: [500, 1000, 2000],
        },
      )
      .toBe(true);

    safety.assertNoErrors();
  });
});

