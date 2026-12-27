# Deployment & Launch-Readiness Checklist

Comprehensive pre-flight verification checklist for going live.

| # | Item | Owner | Verification Method | Status |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Production Build (`RELEASE_BUILD=1`)** | Dev / Owner | Build with `RELEASE_BUILD=1 pnpm build`. Asserts rejection of dummy placeholders and test keys. Verify zero bracket placeholders in published public pages. | DONE |
| 2 | **Cloudflare Turnstile Keys** | Owner | Provision real production Turnstile site key and secret key from Cloudflare Dashboard. Update `.env.production`. Verify with real browser captcha challenge. | TODO |
| 3 | **Email Provider & From Address** | Owner | Configure production SMTP/Resend API key, verified sending domain, and `EMAIL_FROM` (e.g. `noreply@company.com`). Send test lead inquiry and verify inbox receipt. | TODO |
| 4 | **Allowed Hosts & Host Header Validation** | Dev | Validate reverse proxy forwards canonical `Host` header and Express blocks spoofed Host/SNI headers (rejects non-whitelisted domains). | DONE |
| 5 | **Reverse Proxy & Upload Body Size** | Dev / Owner | Configure reverse proxy (Nginx/Caddy) with `client_max_body_size 12M` (>= 10 MB for admin download uploads), TLS 1.3, HSTS header, and disable Caddy admin API `:2019`. | OWNER DECISION |
| 6 | **Uploads Persistent Storage & Backups** | Owner | Mount persistent disk volume to `UPLOADS_DIR` (e.g. `/var/data/uploads`, including `/downloads`, `/blog`, and `/gallery` directories). Schedule daily automated snapshots and verify file restore. | TODO |
| 7 | **Publish Initial Downloads** | Dev / Owner | Run `pnpm db:seed` or `seedDownloads.ts` once on deployment to verify stored downloads exist and files match catalog entries. | DONE |
| 8 | **MongoDB Production Cluster & Indexes** | Owner | Connect to managed replica set via TLS connection string (`MONGODB_URI`). Run `pnpm db:indexes` to verify unique indexes. Verify snapshot restore. | TODO |
| 9 | **Admin User Creation & MFA Enrollment** | Owner | Run `pnpm admin:create` via CLI on server. Enroll TOTP MFA using production authenticator app. Store encrypted recovery codes securely. Generate 64-byte `SESSION_SECRET`. | TODO |
| 10 | **Dockerfiles & CI Automation** | Dev | Audit container recipes: Dockerfiles exist for API, Web, and Admin. CI builds and tests passing. Container registry push pipeline needed. | DONE |
| 11 | **ZAP DAST Security Re-Scan** | Dev | Run `pnpm test:zap` or `./scripts/zap-baseline.sh` against the built production container to confirm zero high/medium security alerts. | DONE |
| 12 | **Fallback Behaviour in Production** | Owner | **Proposal (Stage 4)**: In `RELEASE_BUILD=1`, if the API is unreachable, suppress all "Illustrative sample" cards and show an honest "temporarily unavailable" notice rather than fake services. | OWNER DECISION |
| 13 | **Owner Marketing Copy & Content Sweep** | Owner | Fill official brand assets: (a) company name replacing provisional `Xgen`; (b) Home hero subtext in Admin Settings; (c) Direct contact phone/email in Admin Settings; (d) Company story paragraphs. | OWNER DECISION |
| 14 | **Purge Database Test Content** | Owner | Wipe ephemeral testing data before public opening: delete test blog posts, test news items, sample download attachments (e.g. test résumé PDFs), and test lead records. | TODO |
| 15 | **Robots.txt & Sitemap Production Audit** | Dev / Owner | Query `https://[DOMAIN]/robots.txt` and `https://[DOMAIN]/sitemap.xml`. Confirm only published services/downloads/news are listed, and `/admin`, `/privacy`, `/terms` are omitted. | DONE |
| 16 | **Google Search Console Submission** | Owner | Verify domain ownership via DNS TXT record in Google Search Console. Submit production sitemap URL `https://[DOMAIN]/sitemap.xml`. | TODO |
| 17 | **Git Remote & Branch Push Decision** | Owner | Review completed branches (`m11-6`, `m12-5`). Execute squash or merge to main and configure upstream remote repository. | OWNER DECISION |

---

## Detailed Section Notes

### Fallback Policy Decision (Item 12)
- **Non-Release Mode (`RELEASE_BUILD=0`)**: Fallback cards labeled "Illustrative sample" are displayed if the API is offline so visual UI regression and smoke tests can verify layout and contrast.
- **Production Mode (`RELEASE_BUILD=1`)**: The recommended launch policy is to show an honest empty/maintenance state ("Services catalog temporarily unavailable. Please contact our team directly.") rather than mock illustrative services, preserving truthfulness without misleading visitors.

### Owner Content Items Required (Item 13)
1. **Company Name**: Replace provisional name `Xgen` in `apps/web/src/config/site.ts` and Admin App Shell.
2. **Direct Contact**: Set real office phone, inquiry email, physical office address, and support hours via Admin Panel (`Settings -> Contact`).
3. **Home Hero Copy**: Set final one-sentence company description via Admin Panel (`Settings -> Home`).
4. **Company Story**: Enter company founding background and verified mission milestones via Admin Panel (`Settings -> Story`).

### Dependency Security Advisories (M11-6.1)
- **`zod`**: Direct bump to `4.6.7` (published 2026-10-12, $\ge 14$ days old). Resolves GHSA-mrhx-c7xc-m3w5 (0 advisories).
- **`qs`**: Workspace override to exact `6.16.1` (published 2026-10-14, $\ge 14$ days old). Resolves GHSA-6pq8-jhm2-2vcw (0 advisories).
- **`body-parser`**: Vulnerable range `>=2.0.0 <2.4.0` (GHSA-27r3-jxmh-p828). Patched in `2.4.0`, published `2026-10-22` (9.0 days old). **Eligible on 2026-11-05** under 14-day project rule.
- **`undici` & `minimatch`**: Dev/tooling dependencies only (via `jsdom`/`vitest` and `eslint`), not bundled or reachable in production runtime. `minimatch@11.0.1` published 2026-10-27 is eligible on 2026-11-10.

