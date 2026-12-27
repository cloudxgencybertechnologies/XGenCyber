import { test, expect } from '@playwright/test';

const ROUTES = ['/', '/services'];

const VIEWPORTS = [
  { name: 'mobile-360', width: 360, height: 740 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1024', width: 1024, height: 768 },
  { name: 'desktop-1440', width: 1440, height: 900 },
];

test.describe('Layout Overflow & CSP Verification (M11-2 ITEM E)', () => {
  for (const route of ROUTES) {
    for (const vp of VIEWPORTS) {
      test(`verifies no horizontal overflow and no CSP violations on "${route}" at ${vp.width}x${vp.height} (${vp.name})`, async ({
        page,
      }) => {
        const consoleCspErrors: string[] = [];

        page.on('console', (msg) => {
          const text = msg.text();
          if (
            text.includes('Content Security Policy') ||
            text.includes('Refused to') ||
            text.includes('CSP')
          ) {
            consoleCspErrors.push(`[${msg.type()}] ${text}`);
          }
        });

        // Track securitypolicyviolation events
        await page.addInitScript(() => {
          (window as unknown as { __cspViolations: string[] }).__cspViolations = [];
          document.addEventListener('securitypolicyviolation', (e) => {
            (window as unknown as { __cspViolations: string[] }).__cspViolations.push(
              `Violation: ${e.blockedURI} violated ${e.violatedDirective}`
            );
          });
        });

        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle');

        // Check horizontal overflow
        const overflow = await page.evaluate(() => {
          const scrollWidth = document.documentElement.scrollWidth;
          const innerWidth = window.innerWidth;
          return {
            scrollWidth,
            innerWidth,
            overflows: scrollWidth > innerWidth,
          };
        });

        expect(
          overflow.overflows,
          `Horizontal layout overflow detected on "${route}" at ${vp.width}px: scrollWidth (${overflow.scrollWidth}px) exceeds innerWidth (${overflow.innerWidth}px)`
        ).toBe(false);

        // Check CSP violations
        const violations = await page.evaluate(
          () => (window as unknown as { __cspViolations: string[] }).__cspViolations || []
        );

        expect(violations, `CSP securitypolicyviolation event detected on "${route}" at ${vp.width}px`).toEqual([]);
        expect(consoleCspErrors, `Console CSP error detected on "${route}" at ${vp.width}px`).toEqual([]);

        // M12-13: Values picture responsiveness on home page
        if (route === '/') {
          const valuesMedia = page.locator('[data-slot="values-media"]');
          if (vp.width === 360) {
            await expect(valuesMedia).toBeHidden();
          } else if (vp.width === 1440) {
            await expect(valuesMedia).toBeVisible();
          }
        }
      });
    }
  }
});
