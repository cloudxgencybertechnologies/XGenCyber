import { test, expect } from '@playwright/test';
import { URLS, SEEDED_ADMIN, SEEDED_SERVICES } from '../support/constants.js';
import { seedDatabase, getTotpCode, disconnectE2eDatabase } from '../support/seed.js';
import { attachSafetyMonitor, assertAdminHeaders } from '../support/safety.js';

test.describe('Flow 2: Service Publish, Cache Revalidation, and Unpublish', () => {
  test.beforeEach(async () => {
    await seedDatabase();
  });

  test.afterAll(async () => {
    await disconnectE2eDatabase();
  });

  test('admin publishes draft service, verifies public display via revalidation, then unpublishes', async ({
    page,
  }) => {
    const safety = attachSafetyMonitor(page);
    const draftService = SEEDED_SERVICES.draft;

    // --- STEP 1: Verify Initial State on Public Site ---
    // Allow-list expected 404 on the unpublished draft slug
    safety.allowUrl(`/services/${draftService.slug}`);
    safety.allowConsoleMessage('status of 404');

    await page.goto('/services');
    await expect(page).toHaveTitle(/Services/i);
    await expect(page.getByRole('heading', { name: draftService.title })).not.toBeVisible();

    const initialDraftResponse = await page.goto(`/services/${draftService.slug}`);
    expect(initialDraftResponse?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();

    // --- STEP 2: Admin Logs In with MFA ---
    safety.allowUrl('/api/v1/admin/auth/me');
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

    // --- STEP 3: Navigate to Services & Open Draft Service ---
    await page.getByRole('link', { name: 'Services', exact: true }).click();
    await expect(page).toHaveURL(/.*services/);
    await expect(page.getByRole('heading', { name: 'Services', exact: true })).toBeVisible();

    const serviceRow = page.getByRole('row', { name: new RegExp(draftService.title, 'i') });
    await expect(serviceRow).toBeVisible();
    await serviceRow.getByRole('link', { name: 'Edit' }).click();

    await expect(page).toHaveURL(/.*services\/[a-f0-9]{24}/);
    await expect(page.getByRole('heading', { name: `Edit: ${draftService.title}` })).toBeVisible();

    // --- STEP 4: Publish Service in Admin ---
    const publishButton = page.getByRole('button', { name: 'Publish', exact: true });
    await expect(publishButton).toBeVisible();
    await publishButton.click();

    // Status changes to published and button changes to Unpublish
    await expect(
      page.getByText(/Service published successfully/i),
    ).toBeVisible({ timeout: 10000 });
    const unpublishButton = page.getByRole('button', { name: 'Unpublish', exact: true });
    await expect(unpublishButton).toBeVisible();

    // --- STEP 5: Verify Public Site Updates (Cache Revalidation) ---
    // Revalidation webhook dispatches asynchronously from API to Next.js
    await expect
      .poll(
        async () => {
          await page.goto('/services');
          return page.getByRole('heading', { name: draftService.title }).isVisible();
        },
        {
          message: 'Expected published service to appear on /services after revalidation webhook',
          timeout: 15000,
          intervals: [500, 1000, 2000],
        },
      )
      .toBe(true);

    await expect
      .poll(
        async () => {
          const detailRes = await page.goto(`/services/${draftService.slug}`);
          const status = detailRes?.status();
          const hasTitle = await page.getByRole('heading', { name: draftService.title }).isVisible();
          return status === 200 && hasTitle;
        },
        {
          message: 'Expected published service detail page to return 200 and display title after revalidation',
          timeout: 15000,
          intervals: [500, 1000, 2000],
        },
      )
      .toBe(true);

    // --- STEP 6: Return to Admin & Unpublish Service ---
    safety.allowUrl('/api/v1/admin/auth/me');
    await page.goto(URLS.ADMIN);
    await page.getByRole('link', { name: 'Services', exact: true }).click();
    await expect(page).toHaveURL(/.*services/);

    const publishedRow = page.getByRole('row', { name: new RegExp(draftService.title, 'i') });
    await expect(publishedRow).toBeVisible();
    await publishedRow.getByRole('link', { name: 'Edit' }).click();

    await expect(page).toHaveURL(/.*services\/[a-f0-9]{24}/);
    await expect(page.getByRole('heading', { name: `Edit: ${draftService.title}` })).toBeVisible();
    const unpublishBtn = page.getByRole('button', { name: 'Unpublish', exact: true });
    await expect(unpublishBtn).toBeVisible();
    await unpublishBtn.click();

    await expect(
      page.getByText(/Service unpublished and reverted to draft/i),
    ).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeVisible();

    // --- STEP 7: Verify Service Disappears from Public Site ---
    await expect
      .poll(
        async () => {
          await page.goto('/services');
          return page.getByRole('heading', { name: draftService.title }).isVisible();
        },
        {
          message: 'Expected unpublished service to disappear from /services',
          timeout: 15000,
          intervals: [500, 1000, 2000],
        },
      )
      .toBe(false);

    await expect
      .poll(
        async () => {
          const res = await page.goto(`/services/${draftService.slug}`);
          return res?.status();
        },
        {
          message: 'Expected unpublished service slug to return 404',
          timeout: 15000,
          intervals: [500, 1000, 2000],
        },
      )
      .toBe(404);

    // Assert safety checks
    safety.assertNoErrors();
  });
});
