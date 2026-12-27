# M10 Production Hardening & Pre-Launch Checklist

This checklist tracks remaining production-readiness work, operational tasks, infrastructure controls, and tracked technical debt across the platform prior to general release.

---

## 1. Production Hosting & Ingress Security

| Task | Security Requirement | Status | Scope & Implementation Notes |
| :--- | :--- | :--- | :--- |
| **Admin CSP & Reverse Proxy Headers** | SEC-052, SEC-056 | Ready for Host Deploy | Deploy reverse proxy configuration (`docs/ADMIN_HOSTING.md`) at `admin.[DOMAIN]`. Host must enforce CSP (`default-src 'none'`), `X-Robots-Tag: noindex, nofollow`, and `Cache-Control: no-store` on HTML entry points. |
| **Cloudflare Access (Zero Trust Ingress)** | SEC-054 | Pending Infra Setup | Configure Cloudflare Access (or identity-aware reverse proxy) in front of `admin.[DOMAIN]` requiring company SSO/MFA before reaching the admin origin. |
| **HSTS Preload Approval** | SEC-053 | Pending DNS Cutover | Verify production domain meets requirements (`max-age=63072000; includeSubDomains; preload`) and submit root domain and subdomains to hstspreload.org. |
| **security.txt Deployment** | SEC-057 | Pending Config | Publish `/.well-known/security.txt` and `/security.txt` on both public site and API origins specifying PGP keys, contact email, and disclosure policy. |

---

## 2. Secrets, External Integrations & Configuration

| Task | Security Requirement | Status | Scope & Implementation Notes |
| :--- | :--- | :--- | :--- |
| **Production Turnstile Keys** | SEC-020, SEC-021 | Pending Keys | Replace local/testing Cloudflare Turnstile keys in `apps/web/.env` and `apps/api/.env` with live Cloudflare production keys. Verify challenge enforcement. |
| **Turnstile Real Key Navigation Verification** | SEC-082 | Pending Production Check | Verify the contact form works after navigating from the home page with a REAL Turnstile key (and from /services to /services/<slug>), ensuring AppLink full-document reload delivers document CSP with frame-src https://challenges.cloudflare.com and widget renders without console errors or CSP violations. |
| **Production Build & Turnstile Validation** | SEC-020, SEC-021 | Pending Deployment | Assert that production builds strictly enforce `RELEASE_BUILD=1` and use real Cloudflare Turnstile keys (never test keys `1x0000...`, `2x0000...`, `3x0000...` or placeholders); never set `RELEASE_BUILD=0` in production. |
| **Live Email Transport (SMTP/API)** | SEC-008, SEC-032 | Pending Credentials | Configure production email provider credentials (`EMAIL_PROVIDER_API_KEY` / SMTP) in `apps/api/.env`. Perform live delivery verification for administrator invitations and security alerts. |
| **Privacy Policy Versioning Alignment** | SEC-040, SEC-041 | Pending Content | Finalize legal privacy policy text and version identifier (e.g. `2026-03-01.1`) simultaneously in `apps/web` consent modals and `apps/api` consent validation schema. |
| **Placeholder Legal Pages** | Non-SEC (Legal) | Pending Content | Replace draft bracketed legal copy on `/privacy`, `/terms`, and `/cookies` with vetted corporate legal documentation. |

---

## 3. Database & Disaster Recovery

| Task | Security Requirement | Status | Scope & Implementation Notes |
| :--- | :--- | :--- | :--- |
| **MongoDB Replica Set** | SEC-046, SEC-047 | Pending Cluster Prov | Ensure production database is provisioned as a multi-node replica set with TLS 1.3 enforced, supporting multi-document ACID transactions across services and auth tables. |
| **Database Backups & Restore Test** | SEC-048 | Pending Drill | Establish automated encrypted snapshot backups (daily full, continuous oplog). Perform and document an end-to-end restore drill into a staging cluster. |

---

## 4. Performance, CI & Pipeline Hardening

| Task | Security Requirement | Status | Scope & Implementation Notes |
| :--- | :--- | :--- | :--- |
| **Argon2 Parameter Load Testing** | SEC-002, SEC-003 | Pending Benchmarking | Execute load test evaluating Argon2id hashing parameters (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 4`) under peak concurrent authentication requests to ensure server stability. |
| **Docker & CI Environment Loading** | SEC-050, SEC-051 | Pending Pipeline | Configure container Dockerfiles and CI build steps to validate presence and strict schemas of all required runtime environment variables before deployment. |
| **Gitleaks CI Secret Scanning** | SEC-055 | Pending Pipeline | Integrate Gitleaks into GitHub Actions / CI workflow to reject any PR containing private keys, token patterns, or environment secrets. |

---

## 5. Technical Debt & API Enhancements

| Task | Security Requirement | Status | Scope & Implementation Notes |
| :--- | :--- | :--- | :--- |
| **Resend / Revoke Invite Endpoints** | SEC-008 (API Debt) | Backlog (Post-M8) | Add `POST /api/v1/admin/users/:id/resend-invite` and `DELETE /api/v1/admin/users/:id/invite` to `apps/api` allowing admins to revoke or re-trigger invitations without full user recreate. |
| **Author / Actor Names in Notes & Audit** | Non-SEC (API Debt) | Backlog (Post-M8) | Currently `LeadNote` records `author` as User ID (`ObjectId`) and `AuditLog` records `actor` as User ID. Update API queries to optionally join/populate human-readable admin names or emails for display. |

---

## 6. Owner Content Before Go-Live

The following content items currently contain bracketed placeholders (`[BRACKET]`) or pending owner copy and must be provided/input by the site owner prior to production launch:

1. **`home.hero` subtext + note**:
   - Subtext and consultation note text in settings (currently using `[CONSULTATION_NOTE]`).
2. **`home.trustItems` 3 and 4**:
   - Trust strip items 3 and 4 (currently using `[ITEM_3_TITLE]`, `[ITEM_4_TITLE]`, etc.).
3. **`company.story`**:
   - Company background and founding narrative on `/company`.
4. **FAQs**:
   - Database has 0 FAQs seeded; 5 fallback FAQs currently render with `[ANSWER PENDING OWNER INPUT]`. Real FAQs must be authored in admin or seeded.
5. **Service Overviews for all 18 seeded services**:
   - Overview descriptions across all 18 services currently carry `[TO BE WRITTEN BY OWNER]`.

### Content Importer Tooling (`content/site-content.json`)
The content importer (`apps/api/src/scripts/importContent.ts`, accessible via `pnpm db:import-content`) provides a validated ingestion mechanism for owner-approved copy:
- **Owner-Approved Copy**: `content/site-content.json` is the canonical owner-supplied content source. It is never edited by automated tasks.
- **Coverage**:
  - Settings: `home.hero`, `home.trustItems`, `company.story`, etc. validated against shared setting schemas.
  - FAQs: validated against `CreateFaqSchema` with status `published`.
  - Services: replaces placeholder overviews (`["[TO BE WRITTEN BY OWNER]"]`) and imports audience, deliverables, process steps, standards, faqs, and SEO fields without modifying structural metadata (status, order, group, title, slug, summary, iconKey).
- **Execution Workflow**:
  - **Dry Run (Default)**: Inspect planned actions without database modifications:
    ```bash
    pnpm db:import-content -- --file content/site-content.json
    ```
  - **Apply Writes**: Requires explicit confirmation matching the connected database name:
    ```bash
    pnpm db:import-content -- --file content/site-content.json --apply --confirm-db sitedb
    ```
  - **Selective Overwrite**:
    ```bash
    pnpm db:import-content -- --file content/site-content.json --apply --confirm-db sitedb --overwrite-settings home.hero --overwrite-services
    ```

### Planned Release Checks & Hardening
- **`RELEASE_BUILD=1` Bracket Placeholder Assertion**:
  - Add an automated smoke check asserting that when built with `RELEASE_BUILD=1`, the public HTML across all public routes fails if it contains any bracket placeholders:
    `"[OWNER"`, `"[ITEM_"`, `"[COMPANY_"`, `"[CONSULTATION_NOTE]"`, `"[CONTACT_"`, `"[PHONE"`, `"[OFFICE"`, `"[ANSWER PENDING"`, `"[TO BE WRITTEN"`.
  - RELEASE_BUILD=1 check fails on bracket placeholders in published content to ensure no placeholder copy can ever leak into the live production environment.
- **Production API Downtime Fallback Hardening**:
  - Production must not fall back to `lib/fallbacks.ts` fake services (nav/services list) when the API is down; keep last good data (via ISR/stale cache) or show a proper service unavailable error boundary. Under no circumstances should test/sample services appear to visitors in production.


