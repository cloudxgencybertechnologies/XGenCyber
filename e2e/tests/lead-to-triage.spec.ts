import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { PORTS, URLS, SEEDED_ADMIN } from '../support/constants.js';
import { seedDatabase, getTotpCode, disconnectE2eDatabase } from '../support/seed.js';
import { attachSafetyMonitor, assertAdminHeaders } from '../support/safety.js';

test.describe('Flow 1: Visitor Lead Submission to Admin Triage', () => {
  test.beforeEach(async () => {
    await seedDatabase();
  });

  test.afterAll(async () => {
    await disconnectE2eDatabase();
  });

  test('submits lead, logs into admin with MFA, updates status, adds note, and exports CSV', async ({
    page,
  }) => {
    const safety = attachSafetyMonitor(page);

    // Forward API requests from static Next.js build.internal placeholder to actual test API origin
    await page.route('**/api/v1/public/leads', async (route) => {
      const request = route.request();
      const url = request.url();
      if (url.includes('build.internal')) {
        const response = await route.fetch({
          url: `${URLS.API}/api/v1/public/leads`,
          headers: {
            ...request.headers(),
            host: `localhost:${PORTS.API}`,
            origin: URLS.WEB,
            referer: `${URLS.WEB}/contact`,
          },
        });
        await route.fulfill({ response });
        return;
      }
      await route.continue();
    });

    const timestamp = Date.now();
    const visitorName = `Jane Doe ${timestamp}`;
    const visitorEmail = `visitor_${timestamp}@example.com`;
    const visitorCompany = 'Acme Security Corp';
    const visitorMessage =
      'Inquiring about enterprise penetration testing and compliance scoping boundaries.';
    const triageNote = 'Spoke with Jane; technical scoping call scheduled for next Tuesday.';

    // Mock Turnstile widget for automated test environment
    await page.addInitScript(() => {
      (window as unknown as { turnstile: unknown }).turnstile = {
        render: (
          _container: unknown,
          params: { callback?: (token: string) => void },
        ) => {
          setTimeout(() => {
            if (params.callback) params.callback('test-e2e-turnstile-token');
          }, 50);
          return 'mock-widget-id';
        },
        reset: () => {},
        remove: () => {},
      };
    });

    // --- STEP 1: Public Web Lead Submission ---
    await page.goto('/contact');
    await expect(page).toHaveTitle(/Contact/i);

    // Fill contact form
    await page.getByLabel('Full Name').fill(visitorName);
    await page.getByLabel('Email Address').fill(visitorEmail);
    await page.getByLabel('Company / Organization').fill(visitorCompany);
    await page.getByLabel('Area of Interest').selectOption('security');
    await page.getByLabel('Message').fill(visitorMessage);
    await page.getByRole('checkbox', { name: /I consent to the collection/i }).check();

    // Turnstile test sitekey completes automatically; wait for submit button to be enabled
    const submitButton = page.getByRole('button', { name: 'Send Message' });
    await expect(submitButton).toBeEnabled({ timeout: 15000 });
    await submitButton.click();

    // Verify submission success state
    await expect(
      page.getByText('Thank you for reaching out. We have received your message and will review it shortly.'),
    ).toBeVisible({ timeout: 10000 });

    // --- STEP 2: Admin Authentication with MFA ---
    safety.allowUrl('/api/v1/admin/auth/me');
    const adminIndexResponse = await page.goto(URLS.ADMIN);
    assertAdminHeaders(adminIndexResponse);

    // Login with email and password
    await page.getByLabel('Email address').fill(SEEDED_ADMIN.email);
    await page.getByLabel('Password').fill(SEEDED_ADMIN.password);
    await page.getByRole('button', { name: 'Sign In' }).click();

    // Verify MFA step and enter TOTP code
    await expect(page.getByLabel('Authentication Code')).toBeVisible({ timeout: 10000 });
    const totpCode = getTotpCode();
    await page.getByLabel('Authentication Code').fill(totpCode);
    await page.getByRole('button', { name: 'Verify MFA Code' }).click();

    // Arrive at dashboard
    await expect(page).toHaveURL(/.*dashboard/, { timeout: 10000 });

    // --- STEP 3: Triage Lead in Admin Control Panel ---
    await page.getByRole('link', { name: 'Leads' }).click();
    await expect(page).toHaveURL(/.*leads/);
    await expect(page.getByRole('heading', { name: 'Leads Inbox' })).toBeVisible();

    // Search for visitor email
    await page.getByLabel('Search').fill(visitorEmail);

    // Locate lead row and click View detail
    const leadRow = page.getByRole('row', { name: new RegExp(visitorEmail, 'i') });
    await expect(leadRow).toBeVisible({ timeout: 10000 });
    await leadRow.getByRole('link', { name: /View detail/i }).click();

    // On Lead detail page
    await expect(page).toHaveURL(/.*leads\/[a-f0-9]{24}/);
    await expect(page.getByRole('heading', { name: visitorName })).toBeVisible();

    // Change status to "contacted" and save
    await page.getByLabel('Change status').selectOption('contacted');
    const saveStatusBtn = page.getByRole('button', { name: 'Save status' });
    await expect(saveStatusBtn).toBeEnabled();
    await saveStatusBtn.click();
    await expect(page.getByText(/Lead status updated to contacted/i)).toBeVisible({ timeout: 10000 });

    // Add internal note
    await page.getByLabel('Add internal note').fill(triageNote);
    await page.getByRole('button', { name: 'Add note' }).click();
    await expect(page.getByText(triageNote)).toBeVisible({ timeout: 10000 });

    // Reload page to verify persistence
    await page.reload();
    await expect(page.getByLabel('Change status')).toHaveValue('contacted');
    await expect(page.getByText(triageNote)).toBeVisible();

    // --- STEP 4: Export CSV & Assert Content & UTF-8 BOM ---
    await page.getByRole('link', { name: /Back to leads/i }).click();
    await expect(page).toHaveURL(/.*leads/);

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export CSV' }).click();
    const download = await downloadPromise;

    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();

    const fileBuffer = fs.readFileSync(downloadPath!);

    // Assert UTF-8 Byte Order Mark (0xEF, 0xBB, 0xBF)
    expect(fileBuffer[0]).toBe(0xef);
    expect(fileBuffer[1]).toBe(0xbb);
    expect(fileBuffer[2]).toBe(0xbf);

    const csvContent = fileBuffer.toString('utf8');
    expect(csvContent).toContain(visitorEmail);
    expect(csvContent).toContain(visitorName);

    // Assert safety checks
    safety.assertNoErrors();
  });
});
