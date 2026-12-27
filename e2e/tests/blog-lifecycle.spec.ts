import { test, expect } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { URLS, SEEDED_ADMIN } from '../support/constants.js';
import { seedDatabase, getTotpCode, disconnectE2eDatabase } from '../support/seed.js';
import { attachSafetyMonitor, assertAdminHeaders } from '../support/safety.js';

test.describe('Flow 4: Admin-Managed Blog Lifecycle (M12-4)', () => {
  const tempCoverPath = path.resolve(process.cwd(), 'temp-e2e-cover.png');
  // 1x1 valid PNG
  const validPngBytes = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
    'hex',
  );

  test.beforeAll(async () => {
    fs.writeFileSync(tempCoverPath, validPngBytes);
  });

  test.afterAll(async () => {
    if (fs.existsSync(tempCoverPath)) {
      fs.unlinkSync(tempCoverPath);
    }
    await disconnectE2eDatabase();
  });

  test.beforeEach(async () => {
    await seedDatabase();
  });

  test('admin creates post, uploads cover, publishes, verifies public site, and unpublishes', async ({
    page,
    request,
  }) => {
    const safety = attachSafetyMonitor(page);
    safety.allowUrl('/api/v1/admin/auth/me');
    safety.allowUrl('/api/v1/admin/blog');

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

    // 2. Navigate to Blog management
    await page.getByRole('link', { name: 'Blog', exact: true }).click();
    await expect(page).toHaveURL(/.*blog/);
    await expect(page.getByRole('heading', { name: 'Blog Posts', exact: true })).toBeVisible();

    // 3. Create a new blog post
    await page.getByRole('button', { name: 'New Post' }).click();
    await expect(page.getByRole('heading', { name: 'New Blog Post' })).toBeVisible();

    await page.getByLabel(/^Title \(max 120\)/i).fill('Securing Modern Cloud Architectures');
    await expect(page.getByLabel(/^Slug/i)).toHaveValue('securing-modern-cloud-architectures');

    await page.getByLabel(/^Excerpt/i).fill('A detailed guide into cloud threat modeling and zero trust defenses.');

    const markdownBody = [
      '## Architecture Overview',
      'Modern security demands defense in depth at every boundary.',
      '',
      '## Identity Isolation',
      'Never share service credentials across clusters.',
      '',
      '## Network Telemetry',
      'Capture and inspect all egress network flows.',
      '',
      'Visit [Documentation](https://example.com) for more details.',
    ].join('\n');

    await page.locator('#post-body').fill(markdownBody);
    await page.getByRole('button', { name: 'Create Draft' }).click();

    // Verify row appears in Draft status
    const postRow = page.getByRole('row', { name: /Securing Modern Cloud Architectures/i });
    await expect(postRow).toBeVisible();
    await expect(postRow.getByText('Draft')).toBeVisible();

    // 4. Upload cover image
    await postRow.getByRole('button', { name: 'Add Cover' }).click();
    await expect(page.getByRole('heading', { name: /Cover Image/i })).toBeVisible();

    await page.locator('#cover-file').setInputFiles(tempCoverPath);
    await page.locator('#cover-alt').fill('Cloud architecture threat boundary diagram');
    await page.getByRole('button', { name: 'Save Cover' }).click();

    await expect(page.getByRole('heading', { name: /Cover Image/i })).not.toBeVisible();
    await expect(postRow.getByText('Cover set')).toBeVisible();

    // 5. Publish post
    await postRow.getByRole('button', { name: 'Publish' }).click();
    const publishDialog = page.getByRole('dialog');
    await expect(publishDialog).toBeVisible();
    await publishDialog.getByRole('button', { name: 'Publish' }).click();

    await expect(postRow.getByText('Published')).toBeVisible();
    await expect(postRow.getByRole('button', { name: 'Unpublish' })).toBeVisible();

    // 6. Public site verification: /blog and /blog/[slug]
    await expect
      .poll(
        async () => {
          await page.goto('/blog');
          return page.getByRole('heading', { name: 'Securing Modern Cloud Architectures' }).isVisible();
        },
        {
          message: 'Expected published post on /blog after revalidation',
          timeout: 15000,
          intervals: [500, 1000, 2000],
        },
      )
      .toBe(true);

    // Verify detail page
    await page.getByRole('heading', { name: 'Securing Modern Cloud Architectures' }).click();
    await expect(page).toHaveURL(/.*blog\/securing-modern-cloud-architectures/);

    await expect(page.getByRole('heading', { level: 1, name: 'Securing Modern Cloud Architectures' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Table of contents' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Architecture Overview' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Identity Isolation' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Network Telemetry' })).toBeVisible();

    // Cover image check
    const coverImg = page.locator('img[alt="Cloud architecture threat boundary diagram"]');
    await expect(coverImg).toBeVisible();

    // Direct proxy check
    const coverRes = await request.get('/api/v1/public/blog/securing-modern-cloud-architectures/cover');
    expect(coverRes.status()).toBe(200);
    expect(coverRes.headers()['content-type']).toBe('image/png');

    // Responsive checks on detail page
    for (const width of [360, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(page.getByRole('heading', { level: 1, name: 'Securing Modern Cloud Architectures' })).toBeVisible();
    }

    // 7. Unpublish the post
    await page.goto(`${URLS.ADMIN}/blog`);
    await expect(postRow).toBeVisible();
    await postRow.getByRole('button', { name: 'Unpublish' }).click();

    const unpublishDialog = page.getByRole('dialog');
    await expect(unpublishDialog).toBeVisible();
    await unpublishDialog.getByRole('button', { name: 'Unpublish' }).click();

    await expect(postRow.getByText('Draft')).toBeVisible();

    // 8. Public detail page returns 404
    await expect
      .poll(
        async () => {
          const res = await request.get('/blog/securing-modern-cloud-architectures');
          return res.status();
        },
        {
          message: 'Expected unpublished post to return 404 after revalidation',
          timeout: 15000,
          intervals: [500, 1000, 2000],
        },
      )
      .toBe(404);
  });
});
