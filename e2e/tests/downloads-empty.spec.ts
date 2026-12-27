import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { seedDatabase, disconnectE2eDatabase } from '../support/seed.js';

test.describe('Downloads Published State E2E (M12-3.4)', () => {
  test.beforeAll(async () => {
    await seedDatabase();
  });

  test.afterAll(async () => {
    await disconnectE2eDatabase();
  });

  const setupCspAndGoto = async (page: import('@playwright/test').Page, path = '/downloads') => {
    await page.addInitScript(() => {
      (window as unknown as { __cspViolations: string[] }).__cspViolations = [];
      document.addEventListener('securitypolicyviolation', (e) => {
        (window as unknown as { __cspViolations: string[] }).__cspViolations.push(
          `${e.blockedURI} violated ${e.violatedDirective}`,
        );
      });
    });
    const res = await page.goto(path, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle');
    return res;
  };

  test('(1) Published state: /downloads renders exactly 3 download cards, real sizes, download links, indexable meta, and zero CSP violations', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const res = await setupCspAndGoto(page, '/downloads');
    expect(res?.status()).toBe(200);

    // Headings
    await expect(page.getByRole('heading', { level: 1, name: 'Free Downloads' })).toBeVisible();
    await expect(page.getByText('DOWNLOAD CENTER')).toBeVisible();
    await expect(page.getByText('Free checklists, templates and reference material.')).toBeVisible();

    // Exactly 3 download cards with real titles
    await expect(page.getByRole('heading', { level: 2, name: 'Incident Response Template' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Linux Privilege Escalation Checklist' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Network Pentesting Lab Setup Guide' })).toBeVisible();

    const h2Count = await page.locator('main h2').count();
    expect(h2Count).toBe(3);

    // Exactly 3 download links
    const dlLinks = page.locator('a[download]');
    await expect(dlLinks).toHaveCount(3);
    await expect(page.locator('a[href="/api/v1/public/downloads/incident-response-template/file"]')).toBeVisible();
    await expect(page.locator('a[href="/api/v1/public/downloads/linux-privilege-escalation-checklist/file"]')).toBeVisible();
    await expect(page.locator('a[href="/api/v1/public/downloads/network-pentesting-lab-setup-guide/file"]')).toBeVisible();

    // Real file sizes formatted from disk
    await expect(page.getByText('37.2 KB')).toBeVisible();
    await expect(page.getByText('3.6 KB')).toBeVisible();
    await expect(page.getByText('3.3 KB')).toBeVisible();

    // No download counts
    const bodyText = await page.innerText('body');
    expect(bodyText).not.toMatch(/\b\d+\s*downloads?\b/i);

    // Robots meta tag is indexable (not noindex)
    const robots = await page.locator('meta[name="robots"]').getAttribute('content');
    expect(robots).toContain('index');
    expect(robots).not.toContain('noindex');

    // Real browser download event for .docx (M12-3.3.1)
    const [docxDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('a[href="/api/v1/public/downloads/incident-response-template/file"]').click(),
    ]);
    expect(docxDownload.suggestedFilename()).toBe('incident-response-template.docx');
    expect(await docxDownload.failure()).toBeNull();
    const docxPath = await docxDownload.path();
    expect(docxPath).toBeTruthy();
    const docxBytes = fs.readFileSync(docxPath!);
    const originalDocxPath = path.resolve(process.cwd(), 'apps/web/public/files/downloads/incident-response-template.docx');
    const originalDocxBytes = fs.readFileSync(originalDocxPath);
    expect(docxBytes.length).toBe(originalDocxBytes.length);
    expect(crypto.createHash('sha256').update(docxBytes).digest('hex')).toBe(
      crypto.createHash('sha256').update(originalDocxBytes).digest('hex'),
    );

    // Real browser download event for .pdf (M12-3.3.1)
    const [pdfDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('a[href="/api/v1/public/downloads/linux-privilege-escalation-checklist/file"]').click(),
    ]);
    expect(pdfDownload.suggestedFilename()).toBe('linux-privilege-escalation-checklist.pdf');
    expect(await pdfDownload.failure()).toBeNull();
    const pdfPath = await pdfDownload.path();
    expect(pdfPath).toBeTruthy();
    const pdfBytes = fs.readFileSync(pdfPath!);
    const originalPdfPath = path.resolve(process.cwd(), 'apps/web/public/files/downloads/linux-privilege-escalation-checklist.pdf');
    const originalPdfBytes = fs.readFileSync(originalPdfPath);
    expect(pdfBytes.length).toBe(originalPdfBytes.length);
    expect(crypto.createHash('sha256').update(pdfBytes).digest('hex')).toBe(
      crypto.createHash('sha256').update(originalPdfBytes).digest('hex'),
    );

    // Direct browser fetch of draft/unpublished slug returns 404 through web route
    const draftRes = await page.request.get('/api/v1/public/downloads/non-existent-or-draft-slug/file');
    expect(draftRes.status()).toBe(404);
    const draftJson = await draftRes.json();
    expect(draftJson.error?.code).toBe('NOT_FOUND');

    // CSP violations check
    const cspViolations = await page.evaluate(
      () => (window as unknown as { __cspViolations: string[] }).__cspViolations,
    );
    expect(cspViolations).toEqual([]);
  });

  test('(2) Published state: Resources menu shows Downloads as an active link to /downloads', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setupCspAndGoto(page, '/');

    const resourcesBtn = page.locator('#resources-menu-button');
    await resourcesBtn.hover();
    const resourcesPanel = page.locator('#resources-mega-menu');
    await expect(resourcesPanel).toBeVisible();

    // Downloads item is an active link to /downloads
    const dlLink = resourcesPanel.locator('a[href="/downloads"]');
    await expect(dlLink).toBeVisible();
    await expect(dlLink).toContainText('Downloads');

    // Downloads item is NOT marked with Coming soon badge
    const dlComingSoon = resourcesPanel.locator('[data-coming-soon="true"]').filter({ hasText: 'Downloads' });
    await expect(dlComingSoon).toHaveCount(0);
  });

  test('(3) Responsive check across 360x740, 768x1024, 1024x768, 1440x900 has no horizontal overflow', async ({
    page,
  }) => {
    const viewports = [
      { width: 360, height: 740 },
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1440, height: 900 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await setupCspAndGoto(page, '/downloads');
      const hasOverflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > window.innerWidth;
      });
      expect(hasOverflow).toBe(false);
    }
  });
});
