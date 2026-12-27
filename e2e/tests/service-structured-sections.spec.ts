import { test, expect } from '@playwright/test';
import { URLS, SEEDED_ADMIN, SEEDED_SERVICES } from '../support/constants.js';
import { seedDatabase, getTotpCode, disconnectE2eDatabase } from '../support/seed.js';
import { attachSafetyMonitor } from '../support/safety.js';

test.describe('M12-8: Service Structured Sections Lifecycle E2E', () => {
  test.beforeEach(async () => {
    await seedDatabase();
  });

  test.afterAll(async () => {
    await disconnectE2eDatabase();
  });

  test('admin populates structured sections, publishes, verifies public order/layout, and unpublishes', async ({
    page,
  }) => {
    const safety = attachSafetyMonitor(page);
    const draftService = SEEDED_SERVICES.draft;

    safety.allowUrl(`/services/${draftService.slug}`);
    safety.allowConsoleMessage('status of 404');
    safety.allowUrl('/api/v1/admin/auth/me');

    // CSP Violation collection
    await page.addInitScript(() => {
      (window as unknown as { __cspViolations: string[] }).__cspViolations = [];
      document.addEventListener('securitypolicyviolation', (e) => {
        (window as unknown as { __cspViolations: string[] }).__cspViolations.push(
          `${e.blockedURI} violated ${e.violatedDirective}`,
        );
      });
    });

    // 1. Admin Login
    await page.goto(URLS.ADMIN);
    await page.getByLabel('Email address').fill(SEEDED_ADMIN.email);
    await page.getByLabel('Password').fill(SEEDED_ADMIN.password);
    await page.getByRole('button', { name: 'Sign In' }).click();

    await expect(page.getByLabel('Authentication Code')).toBeVisible({ timeout: 10000 });
    const totpCode = getTotpCode();
    await page.getByLabel('Authentication Code').fill(totpCode);
    await page.getByRole('button', { name: 'Verify MFA Code' }).click();
    await expect(page).toHaveURL(/.*dashboard/, { timeout: 10000 });

    // 2. Open Draft Service in Admin
    await page.getByRole('link', { name: 'Services', exact: true }).click();
    await expect(page).toHaveURL(/.*services/);
    const row = page.getByRole('row', { name: new RegExp(draftService.title, 'i') });
    await expect(row).toBeVisible();
    await row.getByRole('link', { name: 'Edit' }).click();
    await expect(page).toHaveURL(/.*services\/[a-f0-9]{24}/);

    // 3. Populate Benefits
    await page.getByLabel('Benefits Intro').fill(
      'Enterprise-grade adversarial testing and resilience benchmarks for production LLMs.',
    );
    await page.getByRole('button', { name: 'Add benefit' }).click();
    await page.getByLabel('Benefit 1 Title').fill('Adversarial Robustness');
    await page.getByLabel('Benefit 1 Description').fill(
      'Identify prompt injection and extraction risks before adversary discovery.',
    );

    // 4. Populate Methodology
    await page.getByRole('button', { name: 'Add methodology step' }).click();
    await page.getByLabel('Step 1 Name').fill('Attack Surface Mapping');
    await page.getByLabel('Step 1 Description').fill(
      'Map system prompts, tool capabilities, and downstream data flows.',
    );

    // 5. Populate Why Partner With Us
    await page.getByLabel('Why Partner Intro').fill(
      'Dedicated offensive AI security researchers testing against frontier model techniques.',
    );
    await page.getByRole('button', { name: 'Add reason' }).click();
    await page.getByLabel('Reason 1 Title').fill('Frontier Research');
    await page.getByLabel('Reason 1 Supporting Line').fill(
      'Active contributors to AI safety benchmarks and vulnerability disclosures.',
    );

    // 6. Populate Deliverables descriptions (deliverables 1 & 2 already have titles from seed)
    await page.getByLabel('Deliverable 1 Description').fill(
      'Detailed breakdown of prompt injections and bypass techniques.',
    );
    await page.getByLabel('Deliverable 2 Description').fill(
      'Defense-in-depth mitigations and guardrail configurations.',
    );

    // 7. Save and Publish Service
    await page.getByRole('button', { name: 'Save', exact: true }).first().click();
    await expect(page.getByText('Service saved successfully.')).toBeVisible({ timeout: 10000 });

    const publishBtn = page.getByRole('button', { name: 'Publish', exact: true });
    await publishBtn.click();
    await expect(page.getByText(/Service published successfully/i)).toBeVisible({ timeout: 10000 });

    // 8. Verify Public Site at Desktop (1440x900)
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect
      .poll(
        async () => {
          const res = await page.goto(`/services/${draftService.slug}`);
          return res?.status();
        },
        { timeout: 15000, intervals: [500, 1000, 2000] },
      )
      .toBe(200);

    // Check Hero
    await expect(page.getByRole('heading', { level: 1, name: draftService.title })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Talk to Our Expert' })).toBeVisible();

    // Check Structured Sections
    const benefitsHeading = page.getByRole('heading', {
      level: 2,
      name: `Benefits of ${draftService.title}`,
    });
    const methodologyHeading = page.getByRole('heading', { level: 2, name: 'Our Methodology' });
    const whyPartnerHeading = page.getByRole('heading', { level: 2, name: 'Why Partner With Us' });
    const deliverablesHeading = page.getByRole('heading', {
      level: 2,
      name: 'What You Will Receive',
    });

    await expect(benefitsHeading).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Adversarial Robustness' })).toBeVisible();

    await expect(methodologyHeading).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Attack Surface Mapping' })).toBeVisible();

    await expect(whyPartnerHeading).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Frontier Research' })).toBeVisible();

    await expect(deliverablesHeading).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Vulnerability Matrix' })).toBeVisible();

    // Verify Document Order: Hero -> Benefits -> Methodology -> WhyPartner -> Deliverables -> Inquire
    const positions = await page.evaluate(() => {
      const b = document.getElementById('benefits-heading');
      const m = document.getElementById('methodology-heading');
      const w = document.getElementById('why-partner-heading');
      const d = document.getElementById('deliverables-heading');
      const inq = document.getElementById('inquire');
      if (!b || !m || !w || !d || !inq) return null;
      return [
        b.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING,
        m.compareDocumentPosition(w) & Node.DOCUMENT_POSITION_FOLLOWING,
        w.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING,
        d.compareDocumentPosition(inq) & Node.DOCUMENT_POSITION_FOLLOWING,
      ];
    });
    expect(positions).toEqual([4, 4, 4, 4]);

    // Check Desktop No Horizontal Scrollbar
    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(desktopOverflow).toBe(true);

    // 9. Verify Responsive Mobile (360x740)
    await page.setViewportSize({ width: 360, height: 740 });
    await expect(benefitsHeading).toBeVisible();
    await expect(methodologyHeading).toBeVisible();
    await expect(whyPartnerHeading).toBeVisible();
    await expect(deliverablesHeading).toBeVisible();
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(mobileOverflow).toBe(true);

    // 10. Check Zero CSP Violations
    const violations = await page.evaluate(
      () =>
        ((window as unknown as { __cspViolations: string[] }).__cspViolations || []).filter(
          (v) => !v.includes('eval'),
        ),
    );
    expect(violations).toEqual([]);

    // 11. Unpublish and Verify Reversion to 404
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(URLS.ADMIN);
    await page.getByRole('link', { name: 'Services', exact: true }).click();
    const pubRow = page.getByRole('row', { name: new RegExp(draftService.title, 'i') });
    await pubRow.getByRole('link', { name: 'Edit' }).click();
    await expect(page).toHaveURL(/.*services\/[a-f0-9]{24}/);
    await expect(page.getByRole('heading', { name: `Edit: ${draftService.title}` })).toBeVisible();
    await page.getByRole('button', { name: 'Unpublish', exact: true }).click();
    await expect(page.getByText(/Service unpublished and reverted to draft/i)).toBeVisible({
      timeout: 10000,
    });

    await expect
      .poll(
        async () => {
          const res = await page.goto(`/services/${draftService.slug}`);
          return res?.status();
        },
        { timeout: 15000, intervals: [500, 1000, 2000] },
      )
      .toBe(404);

    safety.assertNoErrors();
  });
});
