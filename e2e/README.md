# End-to-End (E2E) Test Suite

This directory contains Playwright end-to-end integration tests for the public marketing site and the admin control panel.

## Architecture

The E2E suite runs tests using Playwright against real built instances of all three services:

1. **API Server** (`apps/api/dist/server.js`) on port `4000`
   - Connected to dedicated isolated test database `sitedb_e2e` (`mongodb://127.0.0.1:27017/sitedb_e2e`)
   - Uses test Turnstile keys and `EMAIL_TRANSPORT=log`
   - Revalidation webhook configured to notify the public web server
2. **Web Server** (`apps/web` Next.js production build) on port `3000`
   - Serves public marketing pages, service directories, and contact forms
   - Revalidation handler active at `/api/revalidate`
3. **Admin Server** (`apps/admin/dist` static SPA) on port `5173`
   - Static file server with reverse proxy for `/api/*` requests to port `4000`
   - Serves strict security headers and Content Security Policy matching `docs/ADMIN_HOSTING.md`

## Prerequisites & Environment Requirements

1. **MongoDB running on `127.0.0.1:27017`**:
   - The test suite connects to dedicated database `mongodb://127.0.0.1:27017/sitedb_e2e`.
   - Ensure a local MongoDB instance is active before running tests (e.g., `docker compose up -d` or a local `mongod` service).

2. **Requires internet access (Cloudflare Turnstile siteverify test secret); offline runs fail with 503**:
   - The public contact form test in `e2e/tests/lead-to-triage.spec.ts` exercises the real lead creation endpoint with Turnstile token `1x00000000000000000000AA`.
   - The API server calls Cloudflare's outbound siteverify endpoint (`https://challenges.cloudflare.com/turnstile/v0/siteverify`) using the test secret key (`1x0000000000000000000000000000000AA`).
   - Active internet access is required to reach Cloudflare. Offline runs or environments blocking outbound HTTPS will fail with `503 CAPTCHA_UNAVAILABLE`.

3. **Built production artifacts**:
   ```bash
   pnpm build
   ```

4. **Playwright Chromium browser installed**:
   ```bash
   pnpm exec playwright install chromium
   ```

## Running Tests

Run the complete test suite headlessly:

```bash
pnpm test:e2e
```

Run tests interactively in the Playwright UI:

```bash
pnpm test:e2e:ui
```

Run a specific test file:

```bash
pnpm exec playwright test e2e/tests/lead-to-triage.spec.ts
```

## Seeding & Database Isolation

Database state is isolated to `sitedb_e2e`. The helper `e2e/support/seed.ts` wipes all collections and re-seeds:
- An enrolled administrator account with pre-configured TOTP MFA
- Two service groups (`Security Assessments` and `AI Engineering`)
- Two services:
  - One published service (`Cloud Penetration Testing`)
  - One draft service with all required publishing fields ready (`AI Model Red Teaming`)

To run the seeding script directly for debugging:

```bash
pnpm exec tsx --conditions=source e2e/support/seed.ts
```

## Core Test Flows

1. **Flow 1 (`e2e/tests/lead-to-triage.spec.ts`)**:
   - Visitor fills and submits lead inquiry on `/contact` with Turnstile check.
   - Admin logs into admin panel with email, password, and TOTP MFA.
   - Admin triages lead in `/leads`: transitions status to "contacted", adds an internal note, and reloads the page to verify persistence.
   - Admin exports CSV and asserts the downloaded file contains the lead's email and UTF-8 BOM (`0xEF, 0xBB, 0xBF`).

2. **Flow 2 (`e2e/tests/publish-service.spec.ts`)**:
   - Admin logs into admin panel with MFA, opens draft service `AI Model Red Teaming`, and publishes it.
   - Asserts public site (`/services` and `/services/[slug]`) displays the newly published service via Next.js cache revalidation webhook using `expect.poll`.
   - Admin unpublishes the service and asserts it immediately disappears from `/services` and returns HTTP 404 on its slug.

## Safety Checks

All tests attach `attachSafetyMonitor`:
- Zero console errors (only allow-listed: favicon 404, expected 401 unauthenticated check on `/api/v1/admin/auth/me`, and expected 404 on unpublished service slugs).
- Zero network failures (except explicitly allow-listed expected 4xx endpoints).
- Admin security headers and Content Security Policy validated against `docs/ADMIN_HOSTING.md`.
