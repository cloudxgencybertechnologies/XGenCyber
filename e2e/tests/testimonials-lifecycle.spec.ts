import { test, expect } from '@playwright/test';
import { URLS, SEEDED_ADMIN } from '../support/constants.js';
import { seedDatabase, getTotpCode, disconnectE2eDatabase } from '../support/seed.js';
import { attachSafetyMonitor, assertAdminHeaders } from '../support/safety.js';

test.describe('Admin-Managed Testimonials Lifecycle (M12-6)', () => {
  test.afterAll(async () => {
    await disconnectE2eDatabase();
  });

  test.beforeEach(async () => {
    await seedDatabase();
  });

  test('admin creates, publishes, verifies anonymous redaction, unpublishes, and validates home strip', async ({
    page,
  }) => {
    const safety = attachSafetyMonitor(page);
    safety.allowUrl('/api/v1/admin/auth/me');
    safety.allowUrl('/api/v1/admin/testimonials');

    // 0. Initial public empty state, Company menu, and Home page check
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/testimonials');
    await expect(page.getByRole('heading', { level: 1, name: 'Client Testimonials' })).toBeVisible();
    await expect(page.getByText('No testimonials published yet')).toBeVisible();

    // Check Company menu: Testimonials should be "Coming soon"
    await page.locator('#company-menu-button').click();
    const companyPanel = page.locator('#company-mega-menu');
    await expect(companyPanel).toBeVisible();
    const comingSoonTestimonials = companyPanel.locator('[data-coming-soon="true"]', {
      hasText: 'Testimonials',
    });
    await expect(comingSoonTestimonials).toBeVisible();
    await expect(comingSoonTestimonials.getByText('Coming soon')).toBeVisible();

    // Check Home page: No featured testimonials section
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'What Our Clients Say' })).toBeHidden();

    // 1. Admin login with MFA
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

    // 2. Navigate to Testimonials management
    await page.getByRole('link', { name: 'Testimonials', exact: true }).click();
    await expect(page).toHaveURL(/.*testimonials/);
    await expect(page.getByRole('heading', { name: 'Client Testimonials', exact: true })).toBeVisible();

    // 3. Create Testimonial 1 (Named, Featured, Permission Confirmed)
    await page.getByRole('button', { name: 'New Testimonial' }).click();
    const createModal = page.getByRole('dialog');
    await expect(createModal.getByRole('heading', { name: 'New Testimonial' })).toBeVisible();

    await createModal
      .locator('#testimonial-quote')
      .fill('Antigravity delivered the most thorough adversary simulation our enterprise has experienced.');
    await createModal.locator('#testimonial-author-name').fill('Sarah Connor');
    await createModal.locator('#testimonial-author-role').fill('Chief Information Security Officer');
    await createModal.locator('#testimonial-organization').fill('Cyberdyne Systems');
    await createModal.locator('#testimonial-permission-checkbox').check();
    await createModal
      .locator('#testimonial-permission-note')
      .fill('Signed corporate release form REF-2026-99');
    await createModal.locator('#testimonial-featured-checkbox').check();

    await createModal.getByRole('button', { name: 'Create Testimonial' }).click();
    await expect(createModal).not.toBeVisible();

    // Verify row appears in Draft status
    const row1 = page.getByRole('row', { name: /Sarah Connor/i });
    await expect(row1).toBeVisible();
    await expect(row1.getByText('Draft')).toBeVisible();

    // 4. Verify public /testimonials is still empty when in draft
    await page.goto('/testimonials');
    await expect(page.getByText('No testimonials published yet')).toBeVisible();

    // 5. Admin publishes Testimonial 1
    await page.goto(`${URLS.ADMIN}/testimonials`);
    await expect(row1).toBeVisible();
    await row1.getByRole('button', { name: 'Publish' }).click();
    const publishDialog = page.getByRole('dialog');
    await expect(publishDialog).toBeVisible();
    await publishDialog.getByRole('button', { name: 'Publish' }).click();
    await expect(publishDialog).not.toBeVisible();

    await expect(row1.getByText('Published')).toBeVisible();

    // 6. Public site verification: /testimonials card and Company menu active link
    await expect
      .poll(
        async () => {
          await page.goto('/testimonials');
          return page.getByText('Sarah Connor').isVisible();
        },
        {
          message: 'Expected published testimonial on /testimonials after revalidation',
          timeout: 15000,
          intervals: [500, 1000, 2000],
        },
      )
      .toBe(true);

    await expect(page.getByText('Chief Information Security Officer · Cyberdyne Systems')).toBeVisible();

    // Company menu active link
    await page.locator('#company-menu-button').click();
    await expect(companyPanel).toBeVisible();
    const activeTestimonialsLink = companyPanel.locator('a[href="/testimonials"]', {
      hasText: 'Testimonials',
    });
    await expect(activeTestimonialsLink).toBeVisible();

    // Home page featured strip appears
    await expect
      .poll(
        async () => {
          await page.goto('/');
          return page.getByRole('heading', { name: 'What Our Clients Say' }).isVisible();
        },
        {
          message: 'Expected featured testimonials on home page after revalidation',
          timeout: 15000,
          intervals: [500, 1000, 2000],
        },
      )
      .toBe(true);
    await expect(page.getByText('Sarah Connor')).toBeVisible();

    // 7. Create Testimonial 2 (Anonymous, Not Featured)
    await page.goto(`${URLS.ADMIN}/testimonials`);
    await page.getByRole('button', { name: 'New Testimonial' }).click();
    await expect(createModal.getByRole('heading', { name: 'New Testimonial' })).toBeVisible();

    await createModal
      .locator('#testimonial-quote')
      .fill('Their team identified an active credential stuffing pathway within 48 hours.');
    await createModal.locator('#testimonial-anon-checkbox').check();
    await expect(createModal.locator('#testimonial-author-name')).toBeDisabled();
    await createModal.locator('#testimonial-author-role').fill('Head of Infrastructure');
    await createModal.locator('#testimonial-organization').fill('Global Payment Network');
    await createModal.locator('#testimonial-permission-checkbox').check();
    await createModal
      .locator('#testimonial-permission-note')
      .fill('Approval granted via client email dated 2026-10-20');

    await createModal.getByRole('button', { name: 'Create Testimonial' }).click();
    await expect(createModal).not.toBeVisible();

    // Publish Testimonial 2
    const row2 = page.getByRole('row', { name: /Head of Infrastructure/i });
    await expect(row2).toBeVisible();
    await expect(row2.getByText('Anonymous')).toBeVisible();
    await row2.getByRole('button', { name: 'Publish' }).click();
    await expect(publishDialog).toBeVisible();
    await publishDialog.getByRole('button', { name: 'Publish' }).click();
    await expect(publishDialog).not.toBeVisible();
    await expect(row2.getByText('Published')).toBeVisible();

    // 8. Public verification for anonymous testimonial: role & org visible, NO client name in HTML
    await expect
      .poll(
        async () => {
          await page.goto('/testimonials');
          return page.getByText('Head of Infrastructure · Global Payment Network').isVisible();
        },
        {
          message: 'Expected anonymous testimonial on /testimonials after revalidation',
          timeout: 15000,
          intervals: [500, 1000, 2000],
        },
      )
      .toBe(true);

    const publicHtml = await page.content();
    expect(publicHtml).not.toContain('Approval granted via client email');
    expect(publicHtml).not.toContain('REF-2026-99');

    // 9. Admin unpublishes Testimonial 1 (Featured one)
    await page.goto(`${URLS.ADMIN}/testimonials`);
    await expect(row1).toBeVisible();
    await row1.getByRole('button', { name: 'Unpublish' }).click();
    const unpublishDialog = page.getByRole('dialog');
    await expect(unpublishDialog).toBeVisible();
    await unpublishDialog.getByRole('button', { name: 'Unpublish' }).click();
    await expect(unpublishDialog).not.toBeVisible();
    await expect(row1.getByText('Draft')).toBeVisible();

    // 10. Public verification: Testimonial 1 gone, home featured section gone
    await expect
      .poll(
        async () => {
          await page.goto('/testimonials');
          return (await page.getByText('Sarah Connor').isVisible()) === false;
        },
        {
          message: 'Expected Sarah Connor testimonial to be removed after unpublishing',
          timeout: 15000,
          intervals: [500, 1000, 2000],
        },
      )
      .toBe(true);

    // Testimonial 2 is still published
    await expect(page.getByText('Head of Infrastructure · Global Payment Network')).toBeVisible();

    // Home page should now hide the featured section (0 published featured testimonials)
    await expect
      .poll(
        async () => {
          await page.goto('/');
          return (await page.getByRole('heading', { name: 'What Our Clients Say' }).isVisible()) === false;
        },
        {
          message: 'Expected featured section to disappear from home page after unpublishing',
          timeout: 15000,
          intervals: [500, 1000, 2000],
        },
      )
      .toBe(true);

    // 11. Check layout overflow on /testimonials
    await page.goto('/testimonials');
    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    expect(overflow, 'Expected no horizontal overflow on /testimonials').toBe(false);

    safety.assertNoErrors();
  });
});

