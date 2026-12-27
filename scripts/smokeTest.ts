import { spawn, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { ErrorCodes } from '@site/shared';
import { createCountingMockServer } from './smokeHelpers.js';

const PORT = 4000;
const BASE_URL = `http://127.0.0.1:${PORT}`;
function getOriginFromEnv(key: string, fallback: string): string {
  try {
    const envContent = fs.readFileSync(resolve(process.cwd(), 'apps/api/.env'), 'utf8');
    const match = envContent.match(new RegExp(`^${key}=(.+)$`, 'm'));
    if (match) return match[1].trim();
  } catch {
    // fallback
  }
  return fallback;
}

const ADMIN_ORIGIN = getOriginFromEnv('ADMIN_ORIGIN', 'http://localhost:5173');
const WEB_ORIGIN = getOriginFromEnv('WEB_ORIGIN', 'http://localhost:3000');

const WEB_PORT = 3100;
const WEB_BASE_URL = `http://127.0.0.1:${WEB_PORT}`;

async function waitForServer(maxAttempts = 50, delayMs = 200): Promise<void> {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const res = await fetch(`${BASE_URL}/api/v1/health`);
      if (res.status === 200) return;
    } catch {
      // server not ready yet
    }
    await new Promise((r) => setTimeout(r, delayMs));
  }
  throw new Error(`Server failed to start within ${(maxAttempts * delayMs) / 1000}s`);
}

async function waitForWebServer(maxAttempts = 50, delayMs = 200): Promise<void> {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const res = await fetch(`${WEB_BASE_URL}/robots.txt`);
      if (res.status === 200) return;
    } catch {
      // server not ready yet
    }
    await new Promise((r) => setTimeout(r, delayMs));
  }
  throw new Error(`Web server failed to start within ${(maxAttempts * delayMs) / 1000}s`);
}

async function runSmokeTests(): Promise<void> {
  const fetchCachePath = resolve(process.cwd(), 'apps/web/.next/cache/fetch-cache');
  fs.rmSync(fetchCachePath, { recursive: true, force: true });

  let apiServerProcess: ChildProcess | null = null;
  let webProcess: ChildProcess | null = null;

  const cleanupApi = () => {
    try {
      if (apiServerProcess?.pid) apiServerProcess.kill();
    } catch {
      // ignore
    }
  };

  const cleanupWeb = () => {
    try {
      if (webProcess?.pid) webProcess.kill();
    } catch {
      // ignore
    }
  };

  const cleanupAll = () => {
    cleanupApi();
    cleanupWeb();
  };

  process.on('exit', cleanupAll);
  process.on('SIGINT', () => {
    cleanupAll();
    process.exit(1);
  });
  process.on('SIGTERM', () => {
    cleanupAll();
    process.exit(1);
  });

  console.log('[smoke] Starting built API server...');
  apiServerProcess = spawn('node', ['--env-file=apps/api/.env', 'apps/api/dist/server.js'], {
    stdio: 'inherit',
    env: { ...process.env, PORT: String(PORT) },
  });

  try {
    await waitForServer();
    console.log('[smoke] Server is ready. Running checks...');

    // 1. 404 test
    {
      const res = await fetch(`${BASE_URL}/non-existent`);
      const body = (await res.json()) as { error?: { code?: string } };
      if (res.status !== 404 || body.error?.code !== ErrorCodes.NOT_FOUND) {
        throw new Error(
          `404 check failed: status=${res.status} (expected 404), code=${body.error?.code} (expected ${ErrorCodes.NOT_FOUND})`,
        );
      }
      console.log('✓ 404 response carries NOT_FOUND code');
    }

    // 2. Admin POST with wrong Origin
    {
      const res = await fetch(`${BASE_URL}/api/v1/admin/auth/login`, {
        method: 'POST',
        headers: {
          'Origin': 'https://evil.com',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: 'admin@example.com', password: 'ValidPassword123!' }),
      });
      const body = (await res.json()) as { error?: { code?: string } };
      if (res.status !== 403 || body.error?.code !== ErrorCodes.FORBIDDEN) {
        throw new Error(
          `Wrong Origin check failed: status=${res.status} (expected 403), code=${body.error?.code} (expected ${ErrorCodes.FORBIDDEN})`,
        );
      }
      console.log('✓ Wrong Origin carries FORBIDDEN code');
    }

    // 3. Malformed-JSON login
    {
      const res = await fetch(`${BASE_URL}/api/v1/admin/auth/login`, {
        method: 'POST',
        headers: {
          'Origin': ADMIN_ORIGIN,
          'Content-Type': 'application/json',
        },
        body: '{"email": not json',
      });
      const body = (await res.json()) as { error?: { code?: string } };
      if (res.status !== 400 || body.error?.code !== ErrorCodes.VALIDATION_ERROR) {
        throw new Error(
          `Malformed JSON check failed: status=${res.status} (expected 400), code=${body.error?.code} (expected ${ErrorCodes.VALIDATION_ERROR})`,
        );
      }
      console.log('✓ Malformed JSON login carries VALIDATION_ERROR code');
    }

    // 4. Malformed email string (expect generic 401)
    {
      const res = await fetch(`${BASE_URL}/api/v1/admin/auth/login`, {
        method: 'POST',
        headers: {
          'Origin': ADMIN_ORIGIN,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: 'not-an-email', password: 'ValidPassword123!' }),
      });
      const body = (await res.json()) as { error?: { code?: string } };
      if (res.status !== 401 || body.error?.code !== ErrorCodes.INVALID_CREDENTIALS) {
        throw new Error(
          `Malformed email check failed: status=${res.status} (expected 401), code=${body.error?.code} (expected ${ErrorCodes.INVALID_CREDENTIALS})`,
        );
      }
      console.log('✓ Malformed email string carries INVALID_CREDENTIALS code');
    }

    // 5. GET /api/v1/public/groups -> 200 with a data array
    {
      const res = await fetch(`${BASE_URL}/api/v1/public/groups`);
      const body = (await res.json()) as { data?: unknown };
      if (res.status !== 200 || !Array.isArray(body.data)) {
        throw new Error(
          `GET /public/groups check failed: status=${res.status} (expected 200), data isArray=${Array.isArray(body?.data)}`,
        );
      }
      console.log('✓ GET /api/v1/public/groups returns 200 with data array');
    }

    // 5b. GET /api/v1/public/settings -> 200 with a data object
    {
      const res = await fetch(`${BASE_URL}/api/v1/public/settings`);
      const body = (await res.json()) as { data?: unknown };
      if (res.status !== 200 || typeof body.data !== 'object' || body.data === null || Array.isArray(body.data)) {
        throw new Error(
          `GET /public/settings check failed: status=${res.status} (expected 200), body=${JSON.stringify(body)}`,
        );
      }
      console.log('✓ GET /api/v1/public/settings returns 200 with data object');
    }

    // 6. GET /api/v1/public/services/does-not-exist -> 404 with code NOT_FOUND
    {
      const res = await fetch(`${BASE_URL}/api/v1/public/services/does-not-exist`);
      const body = (await res.json()) as { error?: { code?: string } };
      if (res.status !== 404 || body.error?.code !== ErrorCodes.NOT_FOUND) {
        throw new Error(
          `GET /public/services/does-not-exist check failed: status=${res.status} (expected 404), code=${body.error?.code} (expected ${ErrorCodes.NOT_FOUND})`,
        );
      }
      console.log('✓ GET /api/v1/public/services/does-not-exist returns 404 with NOT_FOUND code');
    }

    // 7. POST /api/v1/public/leads with body {} and Origin = WEB_ORIGIN -> 400 with code VALIDATION_ERROR
    {
      const res = await fetch(`${BASE_URL}/api/v1/public/leads`, {
        method: 'POST',
        headers: {
          'Origin': WEB_ORIGIN,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      });
      const body = (await res.json()) as { error?: { code?: string } };
      if (res.status !== 400 || body.error?.code !== ErrorCodes.VALIDATION_ERROR) {
        throw new Error(
          `POST /public/leads empty body check failed: status=${res.status} (expected 400), code=${body.error?.code} (expected ${ErrorCodes.VALIDATION_ERROR})`,
        );
      }
      console.log('✓ POST /api/v1/public/leads with body {} returns 400 with VALIDATION_ERROR code');
    }

    // 8. Unauthenticated GET /api/v1/admin/services -> 401 UNAUTHENTICATED
    {
      const res = await fetch(`${BASE_URL}/api/v1/admin/services`, {
        headers: {
          'Origin': ADMIN_ORIGIN,
        },
      });
      const body = (await res.json()) as { error?: { code?: string } };
      if (res.status !== 401 || body.error?.code !== ErrorCodes.UNAUTHENTICATED) {
        throw new Error(
          `Unauth GET /admin/services check failed: status=${res.status} (expected 401), code=${body.error?.code} (expected ${ErrorCodes.UNAUTHENTICATED})`,
        );
      }
      console.log('✓ Unauthenticated GET /api/v1/admin/services carries UNAUTHENTICATED code');
    }

    // 9. POST /api/v1/admin/services without Origin -> 403 FORBIDDEN
    {
      const res = await fetch(`${BASE_URL}/api/v1/admin/services`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      });
      const body = (await res.json()) as { error?: { code?: string } };
      if (res.status !== 403 || body.error?.code !== ErrorCodes.FORBIDDEN) {
        throw new Error(
          `No-origin POST /admin/services check failed: status=${res.status} (expected 403), code=${body.error?.code} (expected ${ErrorCodes.FORBIDDEN})`,
        );
      }
      console.log('✓ POST /api/v1/admin/services without Origin carries FORBIDDEN code');
    }

    // 10. Unauthenticated GET /api/v1/admin/leads -> 401 UNAUTHENTICATED (Item I)
    {
      const res = await fetch(`${BASE_URL}/api/v1/admin/leads`, {
        headers: {
          'Origin': ADMIN_ORIGIN,
        },
      });
      const body = (await res.json()) as { error?: { code?: string } };
      if (res.status !== 401 || body.error?.code !== ErrorCodes.UNAUTHENTICATED) {
        throw new Error(
          `Unauth GET /admin/leads check failed: status=${res.status} (expected 401), code=${body.error?.code} (expected ${ErrorCodes.UNAUTHENTICATED})`,
        );
      }
      console.log('✓ Unauthenticated GET /api/v1/admin/leads carries UNAUTHENTICATED code');
    }

    // 11. GET /api/v1/admin/leads/export.csv without session -> 401 UNAUTHENTICATED (Item I)
    {
      const res = await fetch(`${BASE_URL}/api/v1/admin/leads/export.csv`, {
        headers: {
          'Origin': ADMIN_ORIGIN,
        },
      });
      const body = (await res.json()) as { error?: { code?: string } };
      if (res.status !== 401 || body.error?.code !== ErrorCodes.UNAUTHENTICATED) {
        throw new Error(
          `Unauth GET /admin/leads/export.csv check failed: status=${res.status} (expected 401), code=${body.error?.code} (expected ${ErrorCodes.UNAUTHENTICATED})`,
        );
      }
      console.log('✓ GET /api/v1/admin/leads/export.csv without session carries UNAUTHENTICATED code');
    }

    // 12. PUT /api/v1/admin/settings/site.contact without Origin -> 403 FORBIDDEN (Item I)
    {
      const res = await fetch(`${BASE_URL}/api/v1/admin/settings/site.contact`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'contact@example.com' }),
      });
      const body = (await res.json()) as { error?: { code?: string } };
      if (res.status !== 403 || body.error?.code !== ErrorCodes.FORBIDDEN) {
        throw new Error(`No-origin PUT /admin/settings/site.contact check failed: status=${res.status}`);
      }
      console.log('✓ PUT /api/v1/admin/settings/site.contact without Origin carries FORBIDDEN code');
    }

    // 13. Blog public & admin smoke checks (M12-4)
    {
      const bRes = await fetch(`${BASE_URL}/api/v1/public/blog`);
      const bBody = (await bRes.json()) as { data?: unknown };
      if (bRes.status !== 200 || !Array.isArray(bBody.data)) throw new Error('GET /public/blog failed');
      const b404 = await fetch(`${BASE_URL}/api/v1/public/blog/does-not-exist`);
      const b404Body = (await b404.json()) as { error?: { code?: string } };
      if (b404.status !== 404 || b404Body.error?.code !== ErrorCodes.NOT_FOUND) throw new Error('Blog 404 check failed');
      const bUnauth = await fetch(`${BASE_URL}/api/v1/admin/blog`, { headers: { Origin: ADMIN_ORIGIN } });
      const bUnauthBody = (await bUnauth.json()) as { error?: { code?: string } };
      if (bUnauth.status !== 401 || bUnauthBody.error?.code !== ErrorCodes.UNAUTHENTICATED) throw new Error('Unauth /admin/blog failed');
      console.log('✓ Blog public and admin routes verified');
    }

    // 14. Newsroom public & admin smoke checks (M12-5)
    {
      const nRes = await fetch(`${BASE_URL}/api/v1/public/newsroom`);
      const nBody = (await nRes.json()) as { data?: unknown; total?: number; page?: number; totalPages?: number; availableCategories?: unknown };
      if (nRes.status !== 200 || !Array.isArray(nBody.data) || !Array.isArray(nBody.availableCategories)) {
        throw new Error('GET /public/newsroom failed');
      }
      const nBad0 = await fetch(`${BASE_URL}/api/v1/public/newsroom?page=0`);
      const nBad0Body = (await nBad0.json()) as { error?: { code?: string } };
      if (nBad0.status !== 400 || nBad0Body.error?.code !== ErrorCodes.VALIDATION_ERROR) throw new Error('Newsroom page=0 check failed');
      const nBadHuge = await fetch(`${BASE_URL}/api/v1/public/newsroom?page=1001`);
      const nBadHugeBody = (await nBadHuge.json()) as { error?: { code?: string } };
      if (nBadHuge.status !== 400 || nBadHugeBody.error?.code !== ErrorCodes.VALIDATION_ERROR) throw new Error('Newsroom page=1001 check failed');
      const nBadCat = await fetch(`${BASE_URL}/api/v1/public/newsroom?category=invalid-category`);
      const nBadCatBody = (await nBadCat.json()) as { error?: { code?: string } };
      if (nBadCat.status !== 400 || nBadCatBody.error?.code !== ErrorCodes.VALIDATION_ERROR) throw new Error('Newsroom bad category check failed');
      const nUnauth = await fetch(`${BASE_URL}/api/v1/admin/newsroom`, { headers: { Origin: ADMIN_ORIGIN } });
      const nUnauthBody = (await nUnauth.json()) as { error?: { code?: string } };
      if (nUnauth.status !== 401 || nUnauthBody.error?.code !== ErrorCodes.UNAUTHENTICATED) throw new Error('Unauth /admin/newsroom failed');
      console.log('✓ Newsroom public and admin routes verified');
    }

    console.log('[smoke] All API smoke checks passed. Stopping API server...');
    cleanupApi();
    apiServerProcess = null;

    // --- Web Server Smoke Tests ---
    console.log('[smoke] Starting built Web server (API stopped)...');
    try {
      fs.rmSync(resolve(process.cwd(), 'apps/web/.next/cache/fetch-cache'), { recursive: true, force: true });
    } catch {
      // ignore
    }
    const require = createRequire(import.meta.url);
    const nextBin = require.resolve('next/dist/bin/next', {
      paths: [resolve(process.cwd(), 'apps/web')],
    });

    webProcess = spawn('node', [nextBin, 'start', 'apps/web', '-p', String(WEB_PORT)], {
      stdio: 'ignore',
      env: {
        ...process.env,
        PORT: String(WEB_PORT),
        NODE_ENV: 'production',
        NEXT_PUBLIC_SITE_URL: `https://localhost:${WEB_PORT}`,
        NEXT_PUBLIC_API_URL: 'http://localhost:4000',
        API_INTERNAL_URL: 'http://localhost:4000',
        REVALIDATE_SECRET: 'production_revalidate_secret_key_32chars_minimum',
        SECURITY_CONTACT_EMAIL: 'security@security-smoke.internal',
        PRIVACY_POLICY_VERSION: process.env.PRIVACY_POLICY_VERSION || '2026-10-01',
        RELEASE_BUILD: '0',
        NEXT_PUBLIC_TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
      },
    });

    await waitForWebServer();
    console.log('[smoke] Web server is ready. Running checks...');

    // 12b. (4) with the API stopped, /services/<valid slug> returns status 500 and no stack trace (D3)
    {
      const validSlugWhenStopped = 'cloud-penetration-testing';
      const stoppedApiRes = await fetch(`${WEB_BASE_URL}/services/${validSlugWhenStopped}`);
      const stoppedApiStatus = stoppedApiRes.status;
      const stoppedApiBody = await stoppedApiRes.text();
      console.log(`[smoke] (D3) With API stopped, /services/${validSlugWhenStopped} returned HTTP status: ${stoppedApiStatus}`);
      if (stoppedApiStatus !== 500) {
        throw new Error(`(D3 violation) With API stopped, /services/${validSlugWhenStopped} expected status 500, got ${stoppedApiStatus}`);
      }
      if (
        (stoppedApiBody.includes('at ') && (stoppedApiBody.includes('.ts:') || stoppedApiBody.includes('.js:'))) ||
        stoppedApiBody.includes('node_modules')
      ) {
        throw new Error('Stack trace leaked in error response when API is unavailable');
      }
      console.log(`✓ (D3) With API stopped, /services/${validSlugWhenStopped} returns 500 without stack trace`);
    }

    // 13. GET / is 200 with fallback content & "Illustrative sample" appears >= 2 times (API stopped)
    const res1 = await fetch(`${WEB_BASE_URL}/`);
    if (res1.status !== 200) {
      throw new Error(`GET / failed: status=${res1.status} (expected 200)`);
    }
    const html1 = await res1.text();
    const illustrativeCount = (html1.match(/Illustrative sample/g) || []).length;
    if (illustrativeCount < 2) {
      throw new Error(
        `Fallback content check failed: "Illustrative sample" appeared ${illustrativeCount} times (expected >= 2)`,
      );
    }
    console.log(`✓ GET / returns 200 with fallback content ("Illustrative sample" count: ${illustrativeCount})`);

    // 14. CSP header has a nonce that differs between two requests
    const csp1 = res1.headers.get('content-security-policy') || '';
    const nonceMatch1 = csp1.match(/'nonce-([a-zA-Z0-9+/=_-]+)'/);
    if (!nonceMatch1) {
      throw new Error(`CSP header missing nonce: ${csp1}`);
    }
    const res2 = await fetch(`${WEB_BASE_URL}/`);
    const csp2 = res2.headers.get('content-security-policy') || '';
    const nonceMatch2 = csp2.match(/'nonce-([a-zA-Z0-9+/=_-]+)'/);
    if (!nonceMatch2) {
      throw new Error(`Second request CSP header missing nonce: ${csp2}`);
    }
    if (nonceMatch1[1] === nonceMatch2[1]) {
      throw new Error(`CSP nonces must differ between requests, got identical: ${nonceMatch1[1]}`);
    }
    console.log('✓ CSP header contains unique nonces across requests');

    // 15. script-src contains no 'unsafe-inline' or 'unsafe-eval'
    const scriptSrcMatch = csp1.match(/script-src\s+([^;]+)/i);
    if (!scriptSrcMatch) {
      throw new Error(`script-src directive not found in CSP: ${csp1}`);
    }
    if (scriptSrcMatch[1].includes("'unsafe-inline'") || scriptSrcMatch[1].includes("'unsafe-eval'")) {
      throw new Error(`script-src contains forbidden unsafe directives: ${scriptSrcMatch[1]}`);
    }
    console.log("✓ CSP script-src contains no 'unsafe-inline' or 'unsafe-eval'");

    // 16. Security headers check:
    if (res1.headers.get('x-content-type-options') !== 'nosniff') {
      throw new Error(`Missing or invalid X-Content-Type-Options: ${res1.headers.get('x-content-type-options')}`);
    }
    if (res1.headers.get('referrer-policy') !== 'strict-origin-when-cross-origin') {
      throw new Error(`Missing or invalid Referrer-Policy: ${res1.headers.get('referrer-policy')}`);
    }
    if (!res1.headers.get('permissions-policy')) {
      throw new Error('Missing Permissions-Policy header');
    }
    if (res1.headers.get('cross-origin-opener-policy') !== 'same-origin') {
      throw new Error(`Missing or invalid Cross-Origin-Opener-Policy: ${res1.headers.get('cross-origin-opener-policy')}`);
    }
    if (res1.headers.has('x-powered-by')) {
      throw new Error('X-Powered-By header should not be present');
    }
    if (res1.headers.has('x-nonce')) {
      throw new Error('x-nonce header leaked in response');
    }
    console.log('✓ Security headers verified (nosniff, Referrer-Policy, Permissions-Policy, COOP, no X-Powered-By, no x-nonce)');

    // 17. The nonce in the CSP header matches the nonce attribute on at least one script tag in HTML
    const nonce1 = nonceMatch1[1];
    const escapedNonce = nonce1.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const scriptNonceRegex = new RegExp(`<script[^>]*\\bnonce=["']?${escapedNonce}["']?[^>]*>`, 'i');
    if (!scriptNonceRegex.test(html1)) {
      throw new Error(`Nonce from CSP (${nonce1}) was not found in any <script> tag in HTML`);
    }
    console.log('✓ CSP nonce matches nonce attribute on HTML script tags');

    // 18. /robots.txt and /.well-known/security.txt return text/plain and nosniff
    const robotsRes = await fetch(`${WEB_BASE_URL}/robots.txt`);
    if (robotsRes.status !== 200 || !robotsRes.headers.get('content-type')?.includes('text/plain')) {
      throw new Error(`/robots.txt check failed: status=${robotsRes.status}, type=${robotsRes.headers.get('content-type')}`);
    }
    if (robotsRes.headers.get('x-content-type-options') !== 'nosniff') {
      throw new Error(`/robots.txt missing X-Content-Type-Options: nosniff (got ${robotsRes.headers.get('x-content-type-options')})`);
    }

    const secTxtRes = await fetch(`${WEB_BASE_URL}/.well-known/security.txt`);
    if (secTxtRes.status !== 200 || !secTxtRes.headers.get('content-type')?.includes('text/plain')) {
      throw new Error(`/.well-known/security.txt check failed: status=${secTxtRes.status}, type=${secTxtRes.headers.get('content-type')}`);
    }
    if (secTxtRes.headers.get('x-content-type-options') !== 'nosniff') {
      throw new Error(`/.well-known/security.txt missing X-Content-Type-Options: nosniff (got ${secTxtRes.headers.get('x-content-type-options')})`);
    }

    const sitemapHeadRes = await fetch(`${WEB_BASE_URL}/sitemap.xml`);
    if (sitemapHeadRes.headers.get('x-content-type-options') !== 'nosniff') {
      throw new Error(`/sitemap.xml missing X-Content-Type-Options: nosniff (got ${sitemapHeadRes.headers.get('x-content-type-options')})`);
    }
    const stoppedSitemapXml = await sitemapHeadRes.text();
    if (stoppedSitemapXml.includes('/services/')) {
      throw new Error(`With API stopped, /sitemap.xml must not contain /services/ entries (got: ${stoppedSitemapXml.slice(0, 500)})`);
    }
    console.log('✓ With API stopped, /sitemap.xml contains no /services/ entries');

    const mediaDir = resolve(process.cwd(), 'apps/web/.next/static/media');
    const fontFiles = fs.existsSync(mediaDir) ? fs.readdirSync(mediaDir).filter((f) => f.endsWith('.woff2')) : [];
    if (fontFiles.length === 0) {
      throw new Error('No .woff2 font file found in apps/web/.next/static/media');
    }
    const fontRes = await fetch(`${WEB_BASE_URL}/_next/static/media/${fontFiles[0]}`);
    if (fontRes.status !== 200) {
      throw new Error(`Font file fetch failed: status=${fontRes.status}`);
    }
    if (fontRes.headers.get('x-content-type-options') !== 'nosniff') {
      throw new Error(`Font file _next/static/media/${fontFiles[0]} missing X-Content-Type-Options: nosniff (got ${fontRes.headers.get('x-content-type-options')})`);
    }
    const svgRes = await fetch(`${WEB_BASE_URL}/images/art-home.svg`);
    if (svgRes.status !== 200 || !svgRes.headers.get('content-type')?.includes('image/svg+xml')) {
      throw new Error(
        `/images/art-home.svg check failed: status=${svgRes.status}, type=${svgRes.headers.get('content-type')}`,
      );
    }
    if (svgRes.headers.get('x-content-type-options') !== 'nosniff') {
      throw new Error(
        `/images/art-home.svg missing X-Content-Type-Options: nosniff (got ${svgRes.headers.get('x-content-type-options')})`,
      );
    }
    console.log('✓ Security headers verified on static files (font, SVG artwork, robots.txt, sitemap.xml, security.txt)');

    // 19. GET /does-not-exist returns 404 with not-found page
    const notFoundRes = await fetch(`${WEB_BASE_URL}/does-not-exist`);
    if (notFoundRes.status !== 404) {
      throw new Error(`GET /does-not-exist status=${notFoundRes.status} (expected 404)`);
    }
    const notFoundHtml = await notFoundRes.text();
    if (!notFoundHtml.includes('Page Not Found') && !notFoundHtml.includes('404')) {
      throw new Error('GET /does-not-exist response did not include not-found content');
    }
    console.log('✓ GET /does-not-exist returns 404 with not-found page');

    // 20. POST /api/revalidate without headers returns 401 with exact shared body
    const revalRes = await fetch(`${WEB_BASE_URL}/api/revalidate`, {
      method: 'POST',
    });
    const revalBody = (await revalRes.json()) as { error?: { code?: string; message?: string } };
    if (
      revalRes.status !== 401 ||
      revalBody.error?.code !== ErrorCodes.UNAUTHENTICATED ||
      revalBody.error?.message !== 'Unauthorized'
    ) {
      throw new Error(`POST /api/revalidate check failed: status=${revalRes.status}, body=${JSON.stringify(revalBody)}`);
    }
    console.log('✓ POST /api/revalidate without headers returns 401 with UNAUTHENTICATED error body');

    // 21. PROVE the caching claim (Item 4d):
    // Start a counting local HTTP server standing in for the API on port 4000.
    console.log('[smoke] Starting counting API server on port 4000 to prove Next.js Data Cache behavior...');
    const countingServer = await createCountingMockServer(PORT);

    try {
      // Revalidate paths before initial load to clear any pre-rendered fallback cache from check 13
      const revalidateSecret = 'production_revalidate_secret_key_32chars_minimum';
      const initialTs = Math.floor(Date.now() / 1000).toString();
      const initialRevalBody = JSON.stringify({ paths: ['/', '/downloads', '/sitemap.xml'] });
      const initialSig = crypto
        .createHmac('sha256', revalidateSecret)
        .update(`${initialTs}.${initialRevalBody}`)
        .digest('hex');
      await fetch(`${WEB_BASE_URL}/api/revalidate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-timestamp': initialTs,
          'x-signature': initialSig,
        },
        body: initialRevalBody,
      });

      // First load: Renders page and fetches from counting server
      const cacheRes1 = await fetch(`${WEB_BASE_URL}/`);
      if (cacheRes1.status !== 200) {
        throw new Error(`Caching test initial GET / failed with status ${cacheRes1.status}`);
      }
      const initialCounts = countingServer.getCounts();
      const countAfterLoad1 = countingServer.getTotalRequests();
      if (countAfterLoad1 === 0) {
        throw new Error('Counting API server received 0 requests on initial load (expected >= 1)');
      }
      console.log(`[smoke] First load received requests: total=${countAfterLoad1}, breakdown=${JSON.stringify(initialCounts)}`);

      // Second load: Repeated page load within revalidate window (served from Next.js Data Cache)
      const cacheRes2 = await fetch(`${WEB_BASE_URL}/`);
      if (cacheRes2.status !== 200) {
        throw new Error(`Caching test repeated GET / failed with status ${cacheRes2.status}`);
      }
      const countAfterLoad2 = countingServer.getTotalRequests();
      const cachedCounts = countingServer.getCounts();
      console.log(`[smoke] Repeated load received requests: total=${countAfterLoad2}, breakdown=${JSON.stringify(cachedCounts)}`);

      if (countAfterLoad2 !== countAfterLoad1) {
        throw new Error(
          `Caching test failed: expected counting API server to receive 0 additional requests on repeated load, but count increased from ${countAfterLoad1} to ${countAfterLoad2}`,
        );
      }
      console.log('✓ Next.js Data Cache verified: 0 network requests to API on repeated load within revalidate window');

      // Call POST /api/revalidate with valid HMAC signature for '/'
      const timestamp = Math.floor(Date.now() / 1000).toString();
      const revalidateBody = JSON.stringify({ paths: ['/'] });
      const signature = crypto
        .createHmac('sha256', revalidateSecret)
        .update(`${timestamp}.${revalidateBody}`)
        .digest('hex');

      const revalidateRes = await fetch(`${WEB_BASE_URL}/api/revalidate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-timestamp': timestamp,
          'x-signature': signature,
        },
        body: revalidateBody,
      });

      if (revalidateRes.status !== 200) {
        const errText = await revalidateRes.text();
        throw new Error(`POST /api/revalidate failed: status=${revalidateRes.status}, body=${errText}`);
      }
      console.log('✓ POST /api/revalidate succeeded with 200');

      // Third load: Next load re-fetches
      const cacheRes3 = await fetch(`${WEB_BASE_URL}/`);
      if (cacheRes3.status !== 200) {
        throw new Error(`Caching test post-revalidation GET / failed with status ${cacheRes3.status}`);
      }
      const countAfterLoad3 = countingServer.getTotalRequests();
      const revalidatedCounts = countingServer.getCounts();
      console.log(`[smoke] Post-revalidation load received requests: total=${countAfterLoad3}, breakdown=${JSON.stringify(revalidatedCounts)}`);

      if (countAfterLoad3 <= countAfterLoad2) {
        throw new Error(
          `Revalidation test failed: expected counting API server to re-fetch after revalidation, but count remained ${countAfterLoad3}`,
        );
      }
      console.log(`✓ Revalidation verified: Next.js re-fetched from API (request count increased from ${countAfterLoad2} to ${countAfterLoad3})`);

      // --- Item I Smoke Checks ---
      // (1) /contact and /services/<valid slug> return 200, their CSP contains challenges.cloudflare.com in script-src and frame-src, and the HTML contains the Turnstile script tag with a nonce equal to the CSP nonce
      for (const path of ['/contact', '/services/cloud-penetration-testing']) {
        const res = await fetch(`${WEB_BASE_URL}${path}`);
        if (res.status !== 200) {
          throw new Error(`(1) Expected 200 for ${path}, got ${res.status}`);
        }
        const csp = res.headers.get('content-security-policy') || '';
        const nonceMatch = csp.match(/'nonce-([a-zA-Z0-9+/=_-]+)'/);
        if (!nonceMatch) {
          throw new Error(`(1) CSP missing nonce for ${path}: ${csp}`);
        }
        const nonce = nonceMatch[1];
        const scriptSrcMatch = csp.match(/script-src\s+([^;]+)/i);
        if (!scriptSrcMatch || !scriptSrcMatch[1].includes('challenges.cloudflare.com')) {
          throw new Error(`(1) CSP script-src missing challenges.cloudflare.com for ${path}: ${csp}`);
        }
        const frameSrcMatch = csp.match(/frame-src\s+([^;]+)/i);
        if (!frameSrcMatch || !frameSrcMatch[1].includes('challenges.cloudflare.com')) {
          throw new Error(`(1) CSP frame-src missing challenges.cloudflare.com for ${path}: ${csp}`);
        }
        const html = await res.text();
        const turnstileScriptMatch = html.match(
          /<script[^>]*src="https:\/\/challenges\.cloudflare\.com\/turnstile\/v0\/api\.js\?render=explicit"[^>]*>/i,
        );
        if (!turnstileScriptMatch) {
          throw new Error(`(1) HTML for ${path} missing Turnstile script tag`);
        }
        const scriptTag = turnstileScriptMatch[0];
        if (!scriptTag.includes(`nonce="${nonce}"`)) {
          throw new Error(`(1) Turnstile script tag nonce does not match CSP nonce (${nonce}) for ${path}: ${scriptTag}`);
        }
        if (!scriptTag.includes('async') || !scriptTag.includes('defer')) {
          throw new Error(`(1) Turnstile script tag missing async or defer attributes for ${path}: ${scriptTag}`);
        }
        console.log(`✓ (1) ${path} returns 200, CSP allows Turnstile in script-src & frame-src, and HTML contains matching nonce script tag`);
      }

      // (2) /, /services, /company, /privacy, /terms, /resources, /products, /downloads, /blog, /newsroom, /testimonials return 200 without Turnstile
      for (const path of ['/', '/services', '/company', '/privacy', '/terms', '/resources', '/products', '/downloads', '/blog', '/newsroom', '/testimonials']) {
        const res = await fetch(`${WEB_BASE_URL}${path}`);
        if (res.status !== 200) throw new Error(`(2) Expected 200 for ${path}, got ${res.status}`);
        const csp = res.headers.get('content-security-policy') || '';
        if (csp.includes('challenges.cloudflare.com')) throw new Error(`(2) CSP for ${path} should NOT contain challenges.cloudflare.com`);
        const html = await res.text();
        if (html.includes('challenges.cloudflare.com/turnstile')) throw new Error(`(2) HTML for ${path} should NOT contain Turnstile script tag`);
        console.log(`✓ (2) ${path} returns 200, CSP omits Turnstile, HTML has no Turnstile script`);
      }

      // (3) /services/<slug the fake API answers 404> returns 404 with the not-found page
      {
        const fake404Res = await fetch(`${WEB_BASE_URL}/services/fake-404-service`);
        if (fake404Res.status !== 404) throw new Error(`(3) Expected 404 for /services/fake-404-service, got ${fake404Res.status}`);
        const fake404Html = await fake404Res.text();
        if (!fake404Html.includes('Page Not Found') && !fake404Html.includes('404')) {
          throw new Error('(3) /services/fake-404-service did not render the not-found page');
        }
        console.log('✓ (3) /services/fake-404-service returns 404 with the not-found page');
      }

      // (5) /privacy, /terms, /blog, /newsroom, and /testimonials contain the noindex robots meta
      for (const path of ['/privacy', '/terms', '/blog', '/newsroom', '/testimonials']) {
        const res = await fetch(`${WEB_BASE_URL}${path}`);
        if (res.status !== 200) throw new Error(`(5) Expected 200 for ${path}, got ${res.status}`);
        const html = await res.text();
        if (!html.toLowerCase().includes('name="robots"') || !html.toLowerCase().includes('noindex')) {
          throw new Error(`(5) HTML for ${path} missing noindex robots meta tag: ${html.slice(0, 500)}`);
        }
        console.log(`✓ (5) ${path} contains noindex robots meta`);
      }

      // /downloads and /products are published and indexable
      const dlRes = await fetch(`${WEB_BASE_URL}/downloads`);
      const dlHtml = await dlRes.text();
      if (dlHtml.includes('noindex')) throw new Error('/downloads must not contain noindex robots meta when published');
      console.log('✓ (5) /downloads is indexable (no noindex)');

      const prodRes = await fetch(`${WEB_BASE_URL}/products`);
      const prodHtml = await prodRes.text();
      if (prodHtml.includes('noindex')) throw new Error('/products must not contain noindex robots meta when published');
      console.log('✓ (5) /products is indexable (no noindex)');

      const sitemapRes = await fetch(`${WEB_BASE_URL}/sitemap.xml`);
      if (sitemapRes.status !== 200) throw new Error(`(5) Expected 200 for /sitemap.xml, got ${sitemapRes.status}`);
      const sitemapXml = await sitemapRes.text();
      if (['/privacy', '/terms', '/resources', '/blog', '/newsroom', '/testimonials'].some((p) => sitemapXml.includes(p))) {
        throw new Error('(5) /sitemap.xml must NOT contain /privacy, /terms, /resources, /blog, /newsroom, or /testimonials');
      }
      if (!sitemapXml.includes('/products') || !sitemapXml.includes('/downloads') || !sitemapXml.includes('/services') || !sitemapXml.includes('/company') || !sitemapXml.includes('/contact')) {
        throw new Error('(5) /sitemap.xml missing required public routes (/products, /downloads, /services, /company, /contact)');
      }
      console.log('✓ (5) /sitemap.xml contains /products, /downloads and core public routes, excludes /privacy, /terms, /resources, /blog, /newsroom, /testimonials');
    } finally {
      await countingServer.close();
    }

    console.log('[smoke] All smoke checks passed successfully!');
  } finally {
    cleanupApi();
    cleanupWeb();
    fs.rmSync(fetchCachePath, { recursive: true, force: true });
    // Wait briefly for process to exit cleanly
    await new Promise((r) => setTimeout(r, 500));
  }
}

runSmokeTests().catch((err) => {
  console.error('[smoke] Smoke tests failed:', err);
  process.exit(1);
});
