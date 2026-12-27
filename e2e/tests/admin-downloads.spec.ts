import { test, expect } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { URLS, SEEDED_ADMIN } from '../support/constants.js';
import { seedDatabase, getTotpCode, disconnectE2eDatabase } from '../support/seed.js';
import { attachSafetyMonitor, assertAdminHeaders } from '../support/safety.js';

test.describe('Flow 3: Admin-Managed Downloads Lifecycle (M12-3.3)', () => {
  const tempTestFilePath = path.resolve(process.cwd(), 'temp-e2e-test-file.txt');
  const testFileContent = 'Antigravity E2E Download Test Content - Security Checklist';

  test.beforeAll(async () => {
    fs.writeFileSync(tempTestFilePath, testFileContent, 'utf-8');
  });

  test.afterAll(async () => {
    if (fs.existsSync(tempTestFilePath)) {
      fs.unlinkSync(tempTestFilePath);
    }
    await disconnectE2eDatabase();
  });

  test.beforeEach(async () => {
    await seedDatabase();
  });

  test('admin logs in, creates a download, uploads file, publishes, verifies public site, and unpublishes', async ({
    page,
    request,
  }) => {
    const safety = attachSafetyMonitor(page);
    safety.allowUrl('/api/v1/admin/auth/me');
    safety.allowUrl('/api/v1/admin/downloads');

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

    // 2. Navigate to Downloads management
    await page.getByRole('link', { name: 'Downloads', exact: true }).click();
    await expect(page).toHaveURL(/.*downloads/);
    await expect(page.getByRole('heading', { name: 'Downloads', exact: true })).toBeVisible();

    // 3. Create a new download
    await page.getByRole('button', { name: 'New Download' }).click();
    await expect(page.getByRole('heading', { name: 'New Download' })).toBeVisible();

    await page.getByLabel(/Title/i).fill('E2E Dynamic Security Checklist');
    await page.getByLabel(/Description/i).fill('Automated end-to-end verification checklist document.');
    await page.getByRole('button', { name: 'Create Download' }).click();

    // Verify row appears in Draft status without a file
    const downloadRow = page.getByRole('row', { name: /E2E Dynamic Security Checklist/i });
    await expect(downloadRow).toBeVisible();
    await expect(downloadRow.getByText('Draft')).toBeVisible();

    // 4. Upload file attachment
    await downloadRow.getByRole('button', { name: 'Upload', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Upload File/i })).toBeVisible();

    const fileInput = page.locator('#download-file-picker');
    await fileInput.setInputFiles(tempTestFilePath);
    await page.getByRole('button', { name: 'Upload File' }).click();

    // Wait for upload modal to close and file metadata to appear in row
    await expect(page.getByRole('heading', { name: /Upload File/i })).not.toBeVisible();
    await expect(downloadRow.getByText('TXT')).toBeVisible();
    await expect(downloadRow.getByRole('button', { name: 'Replace File' })).toBeVisible();

    // 5. Publish the download
    const publishBtn = downloadRow.getByRole('button', { name: 'Publish' });
    await expect(publishBtn).toBeEnabled();
    await publishBtn.click();

    // Confirm dialog
    const confirmDialog = page.getByRole('dialog');
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Publish' }).click();

    // Status updates to Published
    await expect(downloadRow.getByText('Published')).toBeVisible();
    await expect(downloadRow.getByRole('button', { name: 'Unpublish' })).toBeVisible();

    // 6. Public site verification
    await expect
      .poll(
        async () => {
          await page.goto('/downloads');
          return page.getByRole('heading', { level: 2, name: 'E2E Dynamic Security Checklist' }).isVisible();
        },
        {
          message: 'Expected published download to appear on /downloads after revalidation',
          timeout: 15000,
          intervals: [500, 1000, 2000],
        },
      )
      .toBe(true);

    // Real browser download event for .txt (M12-3.3.1)
    const [txtDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('a[href="/api/v1/public/downloads/e2e-dynamic-security-checklist/file"]').click(),
    ]);
    expect(txtDownload.suggestedFilename()).toBe('temp-e2e-test-file.txt');
    expect(await txtDownload.failure()).toBeNull();
    const txtPath = await txtDownload.path();
    expect(txtPath).toBeTruthy();
    const txtBytes = fs.readFileSync(txtPath!);
    const originalTxtBytes = fs.readFileSync(tempTestFilePath);
    expect(txtBytes.length).toBe(originalTxtBytes.length);
    expect(crypto.createHash('sha256').update(txtBytes).digest('hex')).toBe(
      crypto.createHash('sha256').update(originalTxtBytes).digest('hex'),
    );

    // Also download directly via request to verify headers
    const fileRes = await request.get('/api/v1/public/downloads/e2e-dynamic-security-checklist/file');
    expect(fileRes.status()).toBe(200);
    expect(fileRes.headers()['content-type']).toContain('text/plain');
    expect(fileRes.headers()['content-disposition']).toContain('attachment');
    expect(fileRes.headers()['x-content-type-options']).toBe('nosniff');
    const downloadedText = await fileRes.text();
    expect(downloadedText).toBe(testFileContent);

    // 7. Unpublish the download
    await page.goto(`${URLS.ADMIN}/downloads`);
    await expect(downloadRow).toBeVisible();
    await downloadRow.getByRole('button', { name: 'Unpublish' }).click();

    const unpublishDialog = page.getByRole('dialog');
    await expect(unpublishDialog).toBeVisible();
    await unpublishDialog.getByRole('button', { name: 'Unpublish' }).click();

    await expect(downloadRow.getByText('Draft')).toBeVisible();

    // 8. Verify public site no longer shows the unpublished download
    await expect
      .poll(
        async () => {
          await page.goto('/downloads');
          return page.getByRole('heading', { level: 2, name: 'E2E Dynamic Security Checklist' }).isVisible();
        },
        {
          message: 'Expected unpublished download to disappear from /downloads after revalidation',
          timeout: 15000,
          intervals: [500, 1000, 2000],
        },
      )
      .toBe(false);

    // Direct file fetch now returns 404
    const fileAfterUnpublish = await request.get(
      '/api/v1/public/downloads/e2e-dynamic-security-checklist/file',
    );
    expect(fileAfterUnpublish.status()).toBe(404);
  });
});
