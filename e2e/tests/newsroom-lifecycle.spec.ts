import { test, expect } from '@playwright/test';
import { URLS, SEEDED_ADMIN } from '../support/constants.js';
import { seedDatabase, getTotpCode, disconnectE2eDatabase } from '../support/seed.js';
import { attachSafetyMonitor, assertAdminHeaders } from '../support/safety.js';

test.describe('Admin-Managed Newsroom Lifecycle (M12-5)', () => {
  test.afterAll(async () => {
    await disconnectE2eDatabase();
  });

  test.beforeEach(async () => {
    await seedDatabase();
  });

  test('admin creates news item, publishes, edits, unpublishes, and deletes', async ({
    page,
  }) => {
    const safety = attachSafetyMonitor(page);
    safety.allowUrl('/api/v1/admin/auth/me');
    safety.allowUrl('/api/v1/admin/newsroom');

    // 0. Initial public empty state & Resources menu check
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/newsroom');
    await expect(page.getByRole('heading', { level: 1, name: 'Newsroom' })).toBeVisible();
    await expect(page.getByText('No news updates published yet')).toBeVisible();

    // Check Resources menu: Newsroom should be "Coming soon"
    await page.locator('#resources-menu-button').click();
    const resourcesPanel = page.locator('#resources-mega-menu');
    await expect(resourcesPanel).toBeVisible();
    const comingSoonNewsroom = resourcesPanel.locator('[data-coming-soon="true"]', {
      hasText: 'Newsroom',
    });
    await expect(comingSoonNewsroom).toBeVisible();
    await expect(comingSoonNewsroom.getByText('Coming soon')).toBeVisible();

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

    // 2. Navigate to Newsroom management
    await page.getByRole('link', { name: 'Newsroom', exact: true }).click();
    await expect(page).toHaveURL(/.*newsroom/);
    await expect(page.getByRole('heading', { name: 'Newsroom', exact: true })).toBeVisible();

    // 3. Create a new news item in draft status
    await page.getByRole('button', { name: 'New News Item' }).click();
    const createModal = page.getByRole('dialog');
    await expect(createModal.getByRole('heading', { name: 'New News Item' })).toBeVisible();

    await createModal.locator('#news-title').fill('CISA Issues Guidance on Threat Intelligence Sharing');
    await createModal
      .locator('#news-summary')
      .fill('Federal directive encourages private sector reporting of active exploit campaigns.');
    await createModal.locator('#news-category').selectOption('threat-intel');
    await createModal.locator('#news-severity').selectOption('medium');
    await createModal.locator('#news-source-name').fill('CISA Alerts');
    await createModal
      .locator('#news-source-url')
      .fill('https://cisa.gov/news-events/cybersecurity-advisories/aa26-001a');

    await createModal.getByRole('button', { name: 'Create Item' }).click();
    await expect(createModal).not.toBeVisible();

    // Verify row appears in Draft status
    const newsRow = page.getByRole('row', {
      name: /CISA Issues Guidance on Threat Intelligence Sharing/i,
    });
    await expect(newsRow).toBeVisible();
    await expect(newsRow.getByText('Draft')).toBeVisible();

    // 4. Verify public /newsroom is still empty when item is draft
    await page.goto('/newsroom');
    await expect(page.getByText('No news updates published yet')).toBeVisible();

    // 5. Admin publishes the news item
    await page.goto(`${URLS.ADMIN}/newsroom`);
    await expect(newsRow).toBeVisible();
    await newsRow.getByRole('button', { name: 'Publish' }).click();
    const publishDialog = page.getByRole('dialog');
    await expect(publishDialog).toBeVisible();
    await publishDialog.getByRole('button', { name: 'Publish Item' }).click();
    await expect(publishDialog).not.toBeVisible();

    await expect(newsRow.getByText('Published')).toBeVisible();
    await expect(newsRow.getByRole('button', { name: 'Unpublish' })).toBeVisible();

    // 6. Public site verification: /newsroom feed card
    await expect
      .poll(
        async () => {
          await page.goto('/newsroom');
          return page
            .getByRole('heading', {
              name: 'CISA Issues Guidance on Threat Intelligence Sharing',
            })
            .isVisible();
        },
        {
          message: 'Expected published news item on /newsroom after revalidation',
          timeout: 15000,
          intervals: [500, 1000, 2000],
        },
      )
      .toBe(true);

    // Verify card content: title, summary, source host, category, editorial note
    const cardArticle = page.getByRole('article');
    await expect(cardArticle.getByText('Threat Intel', { exact: true })).toBeVisible();
    await expect(cardArticle.getByText('Medium')).toBeVisible();
    await expect(cardArticle.getByText('cisa.gov')).toBeVisible();
    await expect(
      cardArticle.getByText(
        'Federal directive encourages private sector reporting of active exploit campaigns.',
      ),
    ).toBeVisible();
    await expect(
      page.getByText(
        'Summaries are written by our team. Follow the link for the original article.',
      ),
    ).toBeVisible();

    // Verify external link attributes
    const cardLink = cardArticle.getByRole('link', {
      name: /CISA Issues Guidance on Threat Intelligence Sharing/i,
    });
    await expect(cardLink).toHaveAttribute(
      'href',
      'https://cisa.gov/news-events/cybersecurity-advisories/aa26-001a',
    );
    await expect(cardLink).toHaveAttribute('target', '_blank');
    await expect(cardLink).toHaveAttribute('rel', 'noopener noreferrer nofollow');

    // 7. Verify Resources menu shows "Newsroom" as an active link
    await page.locator('#resources-menu-button').click();
    await expect(resourcesPanel).toBeVisible();
    const activeNewsroomLink = resourcesPanel.locator('a[href="/newsroom"]', {
      hasText: 'Newsroom',
    });
    await expect(activeNewsroomLink).toBeVisible();

    // 8. Edit news item summary in Admin UI
    await page.goto(`${URLS.ADMIN}/newsroom`);
    await expect(newsRow).toBeVisible();
    await newsRow.getByRole('button', { name: 'Edit' }).click();

    const editModal = page.getByRole('dialog');
    await expect(editModal.getByRole('heading', { name: 'Edit News Item' })).toBeVisible();
    const updatedSummary =
      'Updated summary: Federal operational directive urges immediate vulnerability mitigation.';
    await editModal.locator('#news-summary').fill(updatedSummary);
    await editModal.getByRole('button', { name: 'Save Changes' }).click();
    await expect(editModal).not.toBeVisible();

    // Verify public /newsroom displays updated summary
    await expect
      .poll(
        async () => {
          await page.goto('/newsroom');
          return page.getByText(updatedSummary).isVisible();
        },
        {
          message: 'Expected updated summary on /newsroom after revalidation',
          timeout: 15000,
          intervals: [500, 1000, 2000],
        },
      )
      .toBe(true);

    // 9. Unpublish the news item
    await page.goto(`${URLS.ADMIN}/newsroom`);
    await expect(newsRow).toBeVisible();
    await newsRow.getByRole('button', { name: 'Unpublish' }).click();

    const unpublishDialog = page.getByRole('dialog');
    await expect(unpublishDialog).toBeVisible();
    await unpublishDialog.getByRole('button', { name: 'Unpublish Item' }).click();
    await expect(unpublishDialog).not.toBeVisible();

    await expect(newsRow.getByText('Draft')).toBeVisible();

    // 10. Public /newsroom returns to empty state & Resources menu reverts
    await expect
      .poll(
        async () => {
          await page.goto('/newsroom');
          return page.getByText('No news updates published yet').isVisible();
        },
        {
          message: 'Expected empty state on /newsroom after unpublishing and revalidation',
          timeout: 15000,
          intervals: [500, 1000, 2000],
        },
      )
      .toBe(true);

    await page.locator('#resources-menu-button').click();
    await expect(resourcesPanel).toBeVisible();
    await expect(
      resourcesPanel.locator('[data-coming-soon="true"]', { hasText: 'Newsroom' }),
    ).toBeVisible();

    // 11. Delete the news item
    await page.goto(`${URLS.ADMIN}/newsroom`);
    await expect(newsRow).toBeVisible();
    await newsRow.getByRole('button', { name: 'Delete' }).click();

    const deleteDialog = page.getByRole('dialog');
    await expect(deleteDialog).toBeVisible();
    await deleteDialog.getByRole('button', { name: 'Delete Item' }).click();
    await expect(deleteDialog).not.toBeVisible();

    await expect(newsRow).not.toBeVisible();
  });
});
