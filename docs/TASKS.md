# TASKS — milestones

Work on ONE milestone at a time. For each: (1) read the referenced docs, (2) write an implementation plan and WAIT for approval, (3) implement, (4) test, (5) report: what changed, tests run, SEC items verified, anything not done, any assumptions or questions.

## M0 — Scaffold and tooling
Docs: ARCHITECTURE, AGENTS.md
Do: pnpm workspace; apps/web, apps/admin, apps/api, packages/shared; TypeScript strict; ESLint + Prettier; Vitest; scripts from AGENTS.md; docker-compose.dev.yml with MongoDB; .gitignore; .env.example per app; create docs/STACK_VERSIONS.md by reading actual installed versions (run the package manager; do not guess).
Accept: pnpm install, typecheck, lint, test all run (even if tests are placeholders); all three apps start in dev; no secrets committed.

## M1 — Shared package
Docs: DATA_MODEL, API_SPEC
Do: Zod schemas and inferred types for every entity and every request body; constants (roles, statuses, categories, iconKeys, budget ranges); error code enum.
Accept: unit tests for schemas (valid, invalid, unknown-field rejection); web, admin, and api import from the package.

## M2 — API foundation
Docs: ARCHITECTURE §3-7, SECURITY (E, F, G)
Do: env validation; Express app factory; helmet, CORS allowlist, request id, pino with redaction, body limits, Zod validate middleware, central error handler, rate-limit middleware, MongoDB connection with graceful shutdown, health route.
Accept: SEC-034, 050 (HSTS header), 053, 054, 055, 061, 064, 071, 072 verified with tests; app refuses to boot with bad env.

## M3 — Models, seed, admin CLI
Docs: DATA_MODEL, CONTENT
Do: Mongoose models with indexes; seed script (dev: groups + 18 services published; prod: draft); pnpm admin:create (prompts for email/name/password, hashes with argon2id, MFA not yet enrolled).
Accept: SEC-001, 002; model tests for validation and indexes; seed is idempotent; CLI never logs the password.

## M4 — Authentication
Docs: API_SPEC (auth), SECURITY (A, B)
Do: session store, login, lockout, TOTP enroll/verify, recovery codes, logout, csrf, me, change-password, invite accept, sessions list/revoke, audit log writes for auth events, auth middleware chain.
Accept: SEC-003 to 011, 020 to 023 verified with Supertest, including: unknown vs known email same response, lockout, MFA bypass attempts, session fixation, CSRF missing/invalid, idle and absolute expiry, NoSQL payloads on login. [✅ Completed with M4.1 Security Fix Pass]

## M5 — Public API
Docs: API_SPEC (public), SECURITY (C, D)
Do: public read endpoints (published only; never leak drafts), POST /public/leads with Turnstile (adapter + mock in tests), honeypot, rate limits, dedupe, consent, hashed IP, email notification (adapter + mock), TTL.
Accept: SEC-030 to 034, 040 to 045 verified; draft services are not reachable; lead tests for each failure path.

## M6 — Admin API
Docs: API_SPEC (admin), DATA_MODEL, SECURITY (B, C)
Do:
- M6a: CRUD and actions for services, groups, users (invite, deactivate, reset MFA), Argon2 IP queue & login throttle getIpIdentity fix.
- M6b: Settings (GET list, GET /:key, PUT /:key with If-Match/upsert), Team (CRUD, server-side initials, If-Match), FAQs (CRUD, scope validation, If-Match), Leads (read list, detail, PATCH status with If-Match, POST notes capped at 100 notes without bumping revision, DELETE with If-Match, CSV export with SEC-035 formula neutralization and backpressure), Dashboard ({newLeads, leadsLast30Days, servicesByStatus, recentAudit[5]}), Audit viewer (entityType/actor/from/to, redacting ipHash/userAgent), Revalidation allowlist builders, Audit lead email HMAC hashing (`hashLeadEmailForAudit`).
Accept: every route covered by auth test (SEC-023); mass-assignment tests (SEC-032); CSV formula test (SEC-035); last-admin protections (SEC-022); publish validation rules; optimistic concurrency (If-Match) on Setting, TeamMember, Faq, Lead status change, and Lead delete.

## M7 — Public website
Docs: DESIGN_SYSTEM, CONTENT, PRD §5, SECURITY (E, H)
- **M7a — Foundation & Home page**:
  - Global layout (navbar with Services dropdown from API, mobile menu, footer).
  - Home page with hero, illustrative mockups, trust strip, services showcase, process steps, spotlight cards, engagement cards, FAQ accordion, CTA panel.
  - 404 not-found and error boundary.
  - SEO: robots.txt, sitemap.xml, /.well-known/security.txt (text/plain), metadata API, Organization JSON-LD with nonce.
  - Revalidation endpoint (POST /api/revalidate) verifying HMAC-SHA256 signature in constant time with timestamp window checks and allowlisted paths.
  - Strict CSP with per-request nonces via src/proxy.ts, Tailwind v4 @theme tokens, next/font self-hosted fonts.
- **M7b — Sub-pages & Contact Form** [✅ Complete]:
  - Phase 2a (Core Infrastructure & Lead Form): pure exact route matcher `shouldAllowTurnstile`, conditional Turnstile CSP, env validation (`PRIVACY_POLICY_VERSION`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`), build script hardening, API CORS `exposedHeaders: ['Retry-After']`, API read helpers & fallbacks, accessible form primitives (`TextField`, `TextArea`, `Select`, `Checkbox`, `FormMessage`), and `LeadForm` + `TurnstileWidget` with full state machine and unit/component tests.
  - Phase 2b (Sub-pages & Verification): Services overview page (/services) and dynamic service detail page (/services/[slug]); Company page (/company) with story, guiding principles placeholders, team cards with honest empty-state, and careers panel; Contact page (/contact) with LeadForm and direct contact details without timing promises; Resources placeholder (/resources), Privacy (/privacy) with policy version & Turnstile disclosures, and Terms (/terms); canonical metadata on all routes; noindex robots headers and sitemap exclusion on legal/resources pages; navigation link integrity tests; built web server smoke test verifying conditional Turnstile CSP, nonce matching, 404 handling, D3 unavailable 500 handling, and data caching.
Accept: SEC-051, 053, 080 to 083 verified; Lighthouse 90+; keyboard-only walkthrough passes; responsive at 390/768/1024/1280/1440; no placeholder facts presented as real; mockups labeled "Illustrative sample"; no link to admin. [✅ Acceptance criteria met]
Note: server-side reads from the web app all share one IP and the 120/min limit; Next.js persistent Data Cache (revalidate: 3600, tags) ensures steady-state visitor requests do not query the API repeatedly.

## M8 — Admin app [DONE]
Docs: PRD §6, DESIGN_SYSTEM, API_SPEC (admin), SECURITY (SEC-052, SEC-056)
- **M8a — Foundation** [✅ Complete]:
  - API CORS fix: `If-Match` in `allowedHeaders`, `['ETag', 'Retry-After']` in `exposedHeaders`.
  - API settings recovery: `GET /admin/settings/:key` returns corrupted setting with `ETag` and `corrupted: true`.
  - Admin dependencies, Vite config, self-hosted fonts (`@fontsource/inter`, `@fontsource/jetbrains-mono`), Tailwind v4 `@theme` tokens.
  - API client (`apps/admin/src/api/client.ts`): relative URLs, credentials include, lazy CSRF, If-Match / ETag handling, 401 handling, typed endpoint functions.
  - Auth state machine context (`unknown`, `anonymous`, `pending_mfa`, `authenticated`).
  - Router (`/login`, `/dashboard`, not-found) with `RequireAuth` guard and minimal login/MFA placeholder.
  - Unit tests for client, auth state, and security invariants (no storage, no inline styles, no `dangerouslySetInnerHTML`).
- **M8c — Shell, Dashboard & Audit** [✅ Complete]:
  - AppShell layout (`components/layout/AppShell.tsx`) with sidebar navigation (links: Dashboard, Services, Groups, Leads, Content, Team, FAQ, Users, Audit log, Account), active `aria-current="page"`, skip link to main content, semantic landmarks (`nav aria-label="Main"`, `main`), mobile toggle (<1024px) with `aria-expanded`, Escape key handler, focus return, and 44px touch targets.
  - Protected layout route in `App.tsx` hosting AppShell; unbuilt section routes directed to `ComingSoonPage` preserving the shell.
  - Typed client methods `getDashboard()` and `listAuditLogs(query)` in `apps/admin/src/api/client.ts` with strict Zod response schemas and contract tests.
  - Abortable data fetching hook `useApiQuery` in `apps/admin/src/hooks/useApiQuery.ts` (race condition prevention, stale response guards, cleanup on unmount/parameter change).
  - Metrics dashboard (`DashboardPage.tsx`) rendering real server metrics (newLeads, leadsLast30Days, published/draft services, recentAudit), skeleton loading, error retry, and 429 rate limit messaging.
  - Accessible audit logs table (`AuditLogsPage.tsx`) with real schema fields, local dates with ISO titles, text-only rendering, URL search params filters (`entityType`, `actor`, `from`, `to`, `limit`), pagination bounds, empty state, and 429 rate limit handling.
- **M8d — Services & Groups**:
  - **M8d-1 — Services List, Groups, Actions [DONE]**:
    - API Client functions: `listServices`, `getService`, `publishService`, `unpublishService`, `deleteService`, `reorderServices`, `listGroups`, `createGroup`, `updateGroup`, `deleteGroup` with strict response schemas and contract tests. Mutating endpoints send `If-Match: formatIfMatch(revision)`.
    - Services List Page (`/services`): table with columns (title, category, group, status badge + text, order, updatedAt), search debounced 300ms, filters in URL query string, pagination controls, status messages with aria-live.
    - Service Actions: Publish, Unpublish, Delete with `ConfirmDialog`. Publish failure displays missing fields in an Alert. 409 CONFLICT prompts user to reload without auto-overwrite.
    - Accessible Reorder: Move up / Move down row buttons enabled only when filtered to a single group and sorted by order; submits atomic reorder payload.
    - Groups Page (`/groups`): lists service groups organized by category, inline/dialog create form, inline edit with optimistic concurrency (`If-Match`), delete with `ConfirmDialog` and error handling for referenced groups.
    - Public Site Revalidation Note: publish/unpublish/reorder actions trigger Next.js cache revalidation automatically via API server revalidation client; no client-side cache busting needed.
  - **M8d-2 — Service Forms [DONE]**:
    - Routes inside AppShell: `/services/new` (create service) and `/services/:id` (edit service) with ObjectId route validation.
    - API Client: `createService(body)` and `updateService(id, revision, body)` with strict response schemas and contract tests.
    - Form sections in order: Basics, Overview, Audience, Deliverables, Process steps, Standards, FAQs, Related services, SEO.
    - Accessible repeatable lists with Move up / Move down / Remove, accessible labels, stable client keys, live region announcements, and focus management.
    - Slug logic: auto-suggest from title on create until manual user edit; locked (read-only) once published (`publishedAt !== null`).
    - Validation: shared `CreateServiceSchema` / `UpdateServiceSchema` client-side validation, error summary, field-level errors, and deep server 400 error mapping (including array paths like `overview.0`, `audience.2.title`).
    - Optimistic concurrency: PATCH sends `If-Match: "<revision>"`. On 409 conflict, prompts to "Reload latest" or "Keep editing" without auto-overwrite.
    - Dirty tracking: navigation and tab-close protection with unsaved changes warnings.
    - Publish/unpublish flow: dirty forms automatically saved before publish; displays publish readiness errors if incomplete; optional "View on public site" link when `VITE_PUBLIC_SITE_URL` is configured.
    - Public Site Revalidation Note: when services are published, unpublished, or updated (if published), the API server dispatches an HMAC-signed revalidation webhook (`buildServiceRevalidationPaths(slug)`) to revalidate Next.js cache tags (`/`, `/services`, `/services/<slug>`). No client-side cache busting required.
- **M8e — Content & Settings [DONE]**:
  - **M8e-1 — Settings Editors (7 Keys) [DONE]**:
    - Settings List Page (`/settings`): replaces ComingSoon on Content nav item; calls `getSetting` in parallel for all 7 keys (`site.contact`, `site.social`, `site.notifications`, `home.hero`, `home.trustItems`, `home.engagement`, `company.story`); displays human labels, one-line descriptions, status (Configured / Not set / Needs repair / Failed to load), revision, and Create/Edit link with accessible table structure (caption, th scope, overflow wrapper).
    - API Client: `getSetting(key)` with `{ status: 'found', data, etag } | { status: 'missing', data: null, etag: null }` and `corrupted: true` support; `updateSetting(key, value, revision?)` with If-Match handling (no header on create, quoted revision on update); strict response schemas and contract tests.
    - Setting Editors (`/settings/:key`): load, missing (create revision 0), existing (update revision), corrupted repair (displays raw payload as text in pre, editable repair form, saves with doc revision), 409 conflict dialog with reload/keep choice, 429 countdown.
    - 7 Specialized Form Editors: `site.contact` (optional fields omitted if empty, multiline address), `site.social` (url validation), `site.notifications` (1-5 emails, admin-only warning, SEC-020), `home.hero` (headline parts with live accent preview), `home.trustItems` (fixed 4 items), `home.engagement` (1-6 cards with 1-6 bullets via RepeatableList), `company.story` (1-6 paragraphs with counter, 0-6 facts).
    - Shared accessible Textarea component with character counter support.
    - Public Site Revalidation Note: saving a setting triggers API server revalidation for affected routes: `home.*` -> `['/']`, `company.story` -> `['/company']`, `site.contact` -> `['/', '/contact']`, `site.social` -> `['/', '/contact', '/company']`, `site.notifications` -> `[]` (admin-only, SEC-020).
  - **M8e-2 — Team Management [DONE]**:
    - Team member directory table (`/team`) with accessible caption, `th scope="col"`, server-derived initials badge, name, role title, order, status text and badge, revision, and actions (Edit, Delete).
    - Team API client (`apps/admin/src/api/team.ts`, `client.ts` barrel): `listTeam`, `createTeamMember`, `updateTeamMember`, `deleteTeamMember`. Request bodies strictly validated with `@site/shared` schemas before sending; server-derived initials is NEVER sent over the wire.
    - Accessible shared `Select` component (`components/common/Select.tsx`) with 44px min-height target and design system tokens.
    - Modular architecture under 300 lines per file: `TeamPage.tsx`, `TeamMemberModal.tsx`, `useTeamMemberForm.ts`.
    - Modal form with real schema limits: name (2-80), role title (1-80), bio (1-400 with character counter), credentials `RepeatableList` (max 6, max 60 chars each with accessible add/remove/move), integer display order, shared Select for draft/published status.
    - Error handling and concurrency: client-side Zod validation summary with autofocus on first invalid field, server 400 nested field error mapping (`credentials.N`), 409 conflict keep/reload flow (never auto-overwrites), 404 handling, 429 rate limit countdown (only when retryAfterSeconds is present), dirty-close confirmation with `ConfirmDialog`.
    - Delete flow with member name in `ConfirmDialog`, quoted revision `If-Match`, live region announcement, and list reload.
    - Public Site Revalidation Note: team changes trigger API revalidation for `['/company']` (as verified in `apps/api/src/services/revalidate.ts:buildTeamRevalidationPaths`).
  - **M8e-3 — FAQ Management [DONE]**:
    - FAQ management table (`/faqs`) with accessible caption, `th scope="col"`, question with accessible line-clamp (no title attr), scope badge, order, status text and badge, revision, and actions (Edit, Delete).
    - Scope filter in URL (`?scope=`) using shared `Select` component with fallback to All scopes on invalid/unknown scope query values.
    - FAQ API client (`apps/admin/src/api/faqs.ts`, `client.ts` barrel): `listFaqs(scope?, signal?)`, `createFaq`, `updateFaq`, `deleteFaq`. Request bodies validated against `@site/shared` schemas (`CreateFaqSchema`, `UpdateFaqSchema`); strict response schemas.
    - Modular architecture under 300 lines per file: `FaqsPage.tsx`, `FaqModal.tsx`, `useFaqForm.ts`.
    - Modal form with real schema limits: question (1-160), answer (1-800 with live character counter), scope Select (home, company, contact), integer display order, status Select (draft, published).
    - Concurrency and error handling: client Zod validation summary with focus on first invalid field, server 400 error mapping, 409 conflict reload/keep choice (with discard confirmation when dirty), 404 handling ("This FAQ no longer exists" + list refresh), 429 countdown (seconds only when retryAfterSeconds is present), dirty-close confirmation with `ConfirmDialog` on Cancel/Escape.
    - Delete flow with question text in `ConfirmDialog`, quoted revision `If-Match`, live region announcement, and list reload.
    - Public Site Revalidation Note: creating, updating, or deleting FAQs triggers API revalidation for affected scopes via `buildFaqRevalidationPaths(scope, previousScope)`: `home` -> `['/']`, `company` -> `['/company']`, `contact` -> `['/contact']`, and updating scope revalidates both old and new scope routes.
- **M8f — Leads Inbox [DONE]**:
  - **M8f-1 — Leads Inbox (List and Detail) [DONE]**: Filterable leads table with debounced search, inclusive date range, and URL filters, pagination up to limit 50, lead detail view with safe text rendering, status transition with optimistic concurrency check (If-Match), and append notes ({text}, at, authorId) with 100-note cap enforcement aligned strictly with the verified API contract (categories: security/ai/both/unsure; serviceTitleSnapshot and noteCount in list; no invented fields).
  - **M8f-2 — Leads Deletion & CSV Export [DONE]**:
    - Client functions: `deleteLead(id, revision)` with quoted `If-Match` revision header returning strict `{ success: true }`, and `exportLeadsCsv(query, signal)` requesting streamed text/csv download with query filters (status, interestCategory, q, inclusive from/to, strictly omitting page/limit) and rate limit error handling (429 with retryAfterSeconds, verified rate limit: 5 exports per 10 minutes from rateLimiter.ts).
    - Lead Delete UI (`LeadDeleteControl`): danger delete button, `ConfirmDialog` warning with lead name, optimistic concurrency (If-Match revision), 409 conflict handling (Reload latest / Keep), 404 handling, 428 precondition, 429 rate limit countdown, and retention policy reminder.
    - Leads CSV Export UI (`LeadExportButton`): header button on `LeadsPage`, export current filters without page/limit, disabled while running, aria-live status announcements, browser Blob download via temporary anchor with URL.revokeObjectURL, rate limit note (10,000 max rows, 5 exports per 10 minutes), and error alerts.
    - Safety and security: Zero PII logging, formula injection neutralization (SEC-035), strict Zod parsing (SEC-030).
- **M8g — Users & Account Security [DONE]**:
  - **M8g-1 — Users List and Activate/Deactivate [DONE]**:
    - Client functions: `listUsers(signal?)` returning `{ users: SafeUser[] }` and `updateUserStatus(id, { isActive })` returning `{ success: true, user: SafeUser }` with strict Zod schema validation and pre-flight ObjectId validation.
    - Users Directory UI (`UsersPage`, `UsersTable`): renders users table with name, email, role, status badge with explicit text, last login (local format or "Never"), creation date, and `(you)` indicator on the active administrator's row.
    - Status Management UI (`UserStatusControl`): accessible `ConfirmDialog` for deactivation/reactivation explaining consequences (immediate session revocation / re-sign-in allowed), aria-live announcements.
    - Security Guards (SEC-022): self-deactivation prevented in UI and handled from server 400 (`FORBIDDEN`); last active admin deactivation prevented in UI when 1 active admin remains and handled from server 409 (`CONFLICT`).
    - Error & Edge cases: 404 triggers list refresh; 429 countdown; rate limits; literal text rendering (no XSS).
    - Route: `/users` replaces the `ComingSoonPage` inside `AppShell`.
  - **M8g-2 — User Invites and MFA Resets [DONE]**:
    - Client API functions (`inviteUser`, `resetUserMfa`) in `apps/admin/src/api/users.ts`: strict request/response Zod schema parsing, ObjectId verification, zero If-Match header, mapping 400/401/404/409 errors.
    - Invite Administrator Flow (`InviteUserModal`): header button on `UsersPage`, fields for name, email, role (fixed text 'admin'), and current password re-auth. Client-side Zod validation with error summary, 409 email conflict handling, 400 INVALID_CURRENT_PASSWORD handling, 401 REAUTH_LIMIT_EXCEEDED sign-out notice, 24h invite link expiry note, and aria-live announcements.
    - Reset MFA Flow (`ResetMfaControl`, `MfaTokenModal`): table action row button with self-reset guard (replaced with explanation text on own row), re-auth confirmation dialog, 404 user not found handling. Displays one-time 1-hour enrollment token in read-only monospace field with `CopyButton` and strict ephemeral in-memory state (token cleared on modal close/Escape; never written to storage, DOM, or logs).
    - Safety & Security: Password cleared on every submit attempt (success and failure); dirty close confirmation; literal text rendering; zero console logging of passwords, tokens, or emails; zero localStorage/sessionStorage writes.
- **M8h — Hardening & Smoke [DONE]**:
  - **M8h-1 — Test and Build Hygiene [DONE]**:
    - Vitest timeouts: explicit `testTimeout: 15000` and `hookTimeout: 15000` in admin (`apps/admin/vite.config.ts`) and web (`apps/web/vitest.config.ts`) configs to prevent false timeouts.
    - Root test script: updated to `pnpm -r --workspace-concurrency=1 test` for deterministic sequential workspace package execution without thread starvation.
    - File size cleanup: all files in `apps/admin/src` verified under 300 lines (split `AuditLogsPage.tsx`, `ProfilePage.tsx`, `GroupsPage.tsx`, `userInvite.test.tsx`, `serviceEdit.test.tsx`, `servicesAndGroups.test.tsx`, `services.test.tsx`, `auth.test.tsx`, `authFlows.test.tsx` mechanically with zero behavior change; `ServicesPage.tsx` deferred to M8h-2).
    - Route-level code splitting: `apps/admin/src/App.tsx` routes for authenticated admin views (`/dashboard`, `/services`, `/services/new`, `/services/:id`, `/groups`, `/leads`, `/leads/:id`, `/settings`, `/settings/:key`, `/team`, `/faqs`, `/users`, `/audit-logs`, `/profile`) converted to `React.lazy` with named export adapters (`.then(m => ({ default: m.X }))`) and a shared accessible `<Suspense>` fallback (`role="status"`, `Loading...`, `aria-live="polite"`) inside the `AppShell` outlet. Auth flow routes (`/login`, `/enroll`, `/accept-invite`, `/enroll/setup`, `/enroll/recovery`) eagerly loaded.
    - Bundle size reduction: main chunk dropped from 637.22 kB (170.66 kB gzip) down to 320.33 kB (98.45 kB gzip) — well below the 500 kB threshold with zero Vite chunk size warnings. Dynamic page chunks: `DashboardPage` 7.35 kB, `ServicesPage` 14.09 kB, `ServiceFormPage` 33.67 kB, `GroupsPage` 11.13 kB, `LeadsPage` 8.54 kB, `LeadDetailPage` 14.64 kB, `SettingsListPage` 6.69 kB, `SettingsEditorPage` 30.16 kB, `TeamPage` 14.30 kB, `FaqsPage` 13.44 kB, `UsersPage` 16.16 kB, `AuditLogsPage` 7.76 kB, `ProfilePage` 8.16 kB.
  - **M8h-2 — Dead Code, Services Refactor & Accessibility [DONE]**:
    - Split `ServicesPage.tsx` into modular subcomponents under 300 lines in `apps/admin/src/pages/services/` (`ServicesFilters.tsx`, `ServicesTable.tsx`, `ServiceRowActions.tsx`, `ServicesReorderButtons.tsx`, `ServicesPagination.tsx`, `ServicesActionDialog.tsx`, `ServicesAlerts.tsx`, `useServicesActions.ts`, `types.ts`).
    - Moved extracted components into page subfolders matching conventions: `pages/groups/`, `pages/audit/`, `pages/profile/`.
    - Retained `ComingSoonPage.tsx` for layout test utility (`layout.test.tsx`).
    - Lead export "to" filter: implemented `buildLocalEndOfDay` in `leadUtils.ts` to construct end-of-day in browser local time, sending exact ISO string for both list query and CSV export.
    - Author and actor display: short 8-character plain-text label with full ID in visually hidden text (`sr-only`) in `AuditLogsTable` and `LeadNotesSection`.
  - **M8h-2.1 — Test Concurrency & Hygiene Fixes [DONE]**:
    - Vitest concurrency: configured `maxWorkers: 4` in `apps/admin/vite.config.ts` to eliminate CPU oversubscription and ensure deterministic execution of root test suite across all 86 test files without timeouts.
    - Test file size cleanup: split `leadsList.test.tsx` (344 lines) into `leadsList.test.tsx` (212 lines) and `leadsFilters.test.tsx` (124 lines), with shared mock fixtures in `leadsTestHelpers.ts` (29 lines); all admin test files strictly under 300 lines.
  - **M8h-3 — Hardening Docs and Built-App Smoke [DONE]**:
    - Admin hosting spec: `docs/ADMIN_HOSTING.md` detailing required production reverse proxy headers for `admin.[DOMAIN]` (strict CSP with `default-src 'none'`, `X-Robots-Tag: noindex, nofollow`, `Cache-Control: no-store` on HTML entrypoints, immutable asset caching, nosniff, Referrer-Policy, Permissions-Policy, HSTS, COOP/CORP, SPA fallback, Nginx/Caddy sample configs, and verified API CORS / cookie requirements).
    - Built-app smoke test: `scripts/adminSmoke.ts` and root script `test:admin-smoke` verifying production dist `index.html` headers, robots meta tag, zero inline scripts/styles, asset HTTP 200 resolution, deep link SPA fallback with no-store, and zero forbidden secrets/literals in JS bundle.
    - Accessibility checklist: `docs/ADMIN_A11Y_CHECKLIST.md` documenting manual keyboard and screen-reader walkthrough for all 13 admin screens marked UNVERIFIED (manual), plus automated test `apps/admin/src/tests/pageHeadingsAndLandmarks.test.tsx` verifying exactly one `<h1>` per screen and AppShell landmarks.
    - M10 deployment checklist: `docs/M10_CHECKLIST.md` documenting remaining production pre-launch requirements linked to SEC IDs.
  - **M8h-3.1 — Hosting Doc and Smoke Fixes [DONE]**:
    - Hosting doc alignment: updated `docs/ADMIN_HOSTING.md` Section 2 with real session cookie attributes from `apps/api/src/lib/cookie.ts` (`__Host-` prefix in production per RFC 6265bis, default name `__Host-sid`, root `Path=/`, `HttpOnly`, `Secure`, `SameSite=strict`, 8-hour max age, and explicit explanation of RFC 6265bis §4.1.3.1 requirements) and real CORS configuration from `apps/api/src/middleware/cors.ts` (allowed headers including `X-CSRF-Token`, `X-Request-Id`, `If-Match`, exposed headers `ETag`, `Retry-After`, and strict 403 `FORBIDDEN` origin guard).
    - Reverse proxy configuration: updated Nginx sample in `docs/ADMIN_HOSTING.md` to place security headers in an included snippet `/etc/nginx/snippets/admin-security-headers.conf` across every location block (documenting Nginx `add_header` block-inheritance override rules), and updated Caddy sample to apply `Cache-Control: no-store` by default across all routes while overriding to immutable exclusively for `/assets/*` (without invalid path-list matchers).
    - HSTS preload alignment: removed `preload` from `Strict-Transport-Security` across all documentation and sample configs, noting in `docs/ADMIN_HOSTING.md` and `docs/TASKS.md` line 174 that preload awaits owner approval before launch.
    - Zod capability probe & JIT mitigation: documented Zod v4 `allowsEval` capability probe behavior under strict CSP without `'unsafe-eval'`; added `z.config({ jitless: true })` in `apps/admin/src/main.tsx` to suppress console CSP warnings; verified via automated test in `apps/admin/src/tests/security.test.ts`.
    - Smoke test enhancements: updated `scripts/adminSmoke.ts` to dynamically extract exact CSP from `docs/ADMIN_HOSTING.md` Section 1A, enumerate and request all 31 files under `apps/admin/dist/assets` asserting HTTP 200 and MIME types (`.js`, `.css`, `.woff`, `.woff2`), and assert complete Section 1 response headers on `index.html`. Verified failing proof by altering a directive in the hosting doc.
Accept: SEC-052, 056 verified; session-expiry handling (redirect to login with message); destructive actions use ConfirmDialog; forms show server validation errors; works at 1024px+ and is usable on tablet.
Note: ComingSoonPage retained for layout.test.tsx route assertions.

## M9 — Hardening and testing [IN PROGRESS]
Docs: SECURITY §I
- **M9-1 — Playwright E2E Setup and Core Flows [DONE]**:
  - Pinned `@playwright/test@1.63.0` devDependency at root (published >14 days ago) with Chromium browser only.
  - Multi-app background server orchestration (`playwright.config.ts`, `e2e/support/startApi.ts`, `e2e/support/startWeb.ts`, `e2e/support/startAdmin.ts`): built API (port 4000) on isolated `sitedb_e2e` database, Next.js production web server (port 3000), and static admin HTTP server (port 5173) with reverse proxying and security headers from `docs/ADMIN_HOSTING.md`.
  - Idempotent database seeder (`e2e/support/seed.ts`): connects to isolated `sitedb_e2e`, clears Next.js fetch-cache, wipes collections, ensures unique indexes, seeds enrolled administrator directly with RFC 9106 Argon2id hash and encrypted TOTP secret, and seeds 2 groups and 2 services (1 published, 1 draft ready to publish).
  - Safety monitor (`e2e/support/safety.ts`): zero console errors (with explicit allow-list for favicon 404, expected 401 unauthenticated check, and draft 404), zero network failures, and strict response header verification on admin entrypoint.
  - Flow 1 (`e2e/tests/lead-to-triage.spec.ts`): visitor fills contact form on web app with Turnstile test token, submits lead; admin authenticates with email/password and TOTP code, searches for lead in triage inbox, transitions status to "contacted", appends internal note, reloads to verify persistence, and exports CSV verifying lead email and UTF-8 BOM (`0xEF, 0xBB, 0xBF`).
  - Flow 2 (`e2e/tests/publish-service.spec.ts`): admin edits draft service and publishes it; verifies public site (`/services` and `/services/[slug]`) displays it via asynchronous HMAC-signed revalidation webhook using `expect.poll`; admin unpublishes service and verifies it disappears from `/services` and returns 404 on slug.
  - Root scripts `test:e2e` and `test:e2e:ui`, `e2e/README.md` documentation, zero lint warnings, and all files strictly under 300 lines.
- **M9-1.1 — E2E & Dependency Fixes [DONE]**:
  - Vite advisory patch: updated and pinned `vite@8.3.3` (newest 8.x published >=14 days ago, resolves GHSA-587h-7wmj-h5pm, GHSA-698v-4r3x-3vcv, GHSA-r825-w8mm-5pxw) via workspace overrides in `pnpm-workspace.yaml` and `apps/admin/package.json`; verified clean full `pnpm audit` (0 vulnerabilities).
  - Strict Admin Security Headers: converted `assertAdminHeaders` in `e2e/support/safety.ts` to a hard assertion (removed skip branch), verified failing proof when `X-Robots-Tag` is omitted and passing when restored.
  - E2E Documentation: updated `e2e/README.md` documenting the local MongoDB prerequisite and the internet access requirement for outbound Cloudflare Turnstile token validation (offline runs fail with 503).
- **M9-2 — Turnstile Test Key Preservation in Local/CI Builds [DONE]**:
  - Root cause correction: `.env.local` was not visible to `build.mjs` (Next loads it later), so the placeholder overrode it; the fix reads `.env.local` in `build.mjs`.
  - Local/CI build preservation: updated `apps/web/scripts/build.mjs` and `apps/web/src/config/env.ts` so local/CI test builds (`RELEASE_BUILD !== '1'`) preserve documented Cloudflare test keys (`1x00000000000000000000AA`, `2x00000000000000000000AB`, `3x00000000000000000000FF`) and `.env.local` configuration, using the dummy placeholder `'0x4AAAAAAAW5h6F-smoke'` only when the key is unset.
  - Release build strictness: release builds (`RELEASE_BUILD=1`) continue to strictly reject test keys and placeholders via `ReleaseEnvSchema`. Real Turnstile widget and challenge behavior is verified with production keys in M10.
  - Verified built artifact: built output in `apps/web/.next` retains `1x00000000000000000000AA` and contains zero occurrences of `0x4AAAAAAAW5h6F-smoke` when configured with the test key.
- **M9-2.1 — Dependency Security Fixes & Guard Review [DONE]**:
  - Next.js security upgrade exception: pinned `next@16.4.1` in `apps/web/package.json` under an approved owner security exception (waiving 14-day release age to patch critical RCEs).
  - Local production run instruction: to run the production build locally with the Cloudflare test key, start with `RELEASE_BUILD=0` (`pnpm --filter web start`); never set `RELEASE_BUILD=0` in production.
- **M9-3 — OWASP ZAP Baseline Security Scan [DONE]**:
  - Pinned Docker scanner: executed OWASP ZAP baseline scan (`ghcr.io/zaproxy/zaproxy:stable`) on 2026-10-23 via `scripts/zap-baseline.sh`.
  - Scan results: Web (36 URLs, 0 FAIL, 8 WARN, 60 PASS); API (20 URLs, 0 FAIL, 0 WARN, 67 PASS); Admin (7 URLs, 0 FAIL, 4 WARN, 64 PASS).
  - Triage & Reporting: documented full scan output and triage in `docs/SECURITY_SCAN_M9.md` with remediation plans.
- **M9-4 — Fix Turnstile Blocked on Client-Side Navigation [DONE]**:
  - Root cause: Web Content Security Policy (CSP) is per-document. Pages without a form (`/`, `/services`, `/company`, etc.) omit Turnstile from their CSP (no `frame-src https://challenges.cloudflare.com`). When a visitor navigated to `/contact` or `/services/[slug]` via Next.js client-side soft navigation (`next/link`), the browser retained the initial document's CSP, blocking the Turnstile iframe/script (`Framing https://challenges.cloudflare.com violates default-src 'self'`).
  - Architecture fix: created `apps/web/src/components/AppLink.tsx`, which inspects target paths using `shouldAllowTurnstile` from `routes.ts` (reusing the exact CSP logic without duplicated route lists). Routes requiring Turnstile (`/contact` and `/services/[slug]`) render a standard `<a href>` forcing a full document load and acquiring the correct per-document CSP; all other routes preserve fast `next/link` client-side navigation. Replaced `next/link` across all 14 web application components.
  - Regression guards: added unit tests and static AST/scanner tests in `apps/web/src/tests/appLink.test.tsx` verifying route rendering and asserting zero imports of `next/link` outside `AppLink.tsx` and zero use of `router.push`/`replace`.
  - Playwright E2E verification: added `e2e/tests/turnstile-navigation.spec.ts` (`@internet` tagged) verifying unmocked Turnstile navigation from `/` to `/contact` and from `/services` to `/services/[slug]` passes without CSP violations or blocked URI errors.
- **M9-5 — Form Method, Nosniff on Static Files, and True Line Counts [DONE]**:
  - Form method hardening (Alerts 10024 & 10031): added explicit `method="post"` to fallback HTML `<form>` element in `apps/web/src/components/form/LeadForm.tsx`. This prevents unhydrated/no-JS form submission from appending user input fields into URL query parameters (which triggered ZAP sensitive info in URL alert 10024 and reflection alert 10031). Added unit test `apps/web/src/tests/leadFormMethod.test.tsx` verifying rendered HTML contains `method="post"`.
  - Static asset nosniff headers (Alert 10021): configured `async headers()` in `apps/web/next.config.ts` applying `X-Content-Type-Options: nosniff` to static routes bypassed by middleware matcher (`/_next/static/:path*`, `/_next/image/:path*`, `/robots.txt`, `/sitemap.xml`, `/.well-known/security.txt`, `/favicon.ico`, and static media extensions). Extended `scripts/smokeTest.ts` to assert `nosniff` on `robots.txt`, `sitemap.xml`, `security.txt`, and `.woff2` font files.
  - ZAP baseline triage update: updated `docs/SECURITY_SCAN_M9.md` triage table marking 10021, 10024, and 10031 resolved in M9-5 (verified via `smokeTest.ts` and `leadFormMethod.test.tsx` pending Docker re-scan, with container re-scan deferred until local Docker engine is running).
- **M9g — Local Build Env Resolution & Admin Settings 404 Verification [DONE]**:
  - Web build env resolution: extracted `parseEnvFile`, `readEnvLocal`, and `resolveLocalEnv` in `apps/web/scripts/build.mjs`. In local/CI builds (`RELEASE_BUILD !== '1'`), all variables that receive placeholders (`API_INTERNAL_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL`, etc.) are resolved from `.env.local` with precedence `process.env > .env.local > placeholder`.
  - Placeholder fallback warning: when a local build falls back to a placeholder for `NEXT_PUBLIC_API_URL`, a loud warning is emitted: `[build] WARNING: NEXT_PUBLIC_API_URL not set, forms will POST to build.internal`.
  - Web bundle proof: rebuilding with only `.env.local` set results in zero occurrences of `build.internal` in `apps/web/.next/static`.
  - Admin settings 404 verification: confirmed `GET /api/v1/admin/settings/:key` returns 404 when setting document does not exist in DB; all 5 unseeded keys (`site.notifications`, `home.hero`, `home.trustItems`, `home.engagement`, `company.story`) are valid keys in `SettingKeySchema`; admin client converts 404 into `missing` state; form renders with "Not configured yet" badge, empty/default fields, and zero error banners; submit issues create PUT without `If-Match` returning 201; verified by existing unit test `missing setting (404): renders create state, submit sends PUT without If-Match` in `apps/admin/src/tests/settingsEditor.test.tsx`.
- **M11-4 — Header, Services mega menu (desktop) and accessible mobile navigation [DONE]**:
  - Accessible disclosure mega menu: implemented WAI-ARIA disclosure pattern (`aria-expanded`, `aria-controls`, `hidden={!isOpen}`) with featured services (capped at 8) and categorized columns (Cybersecurity and AI Solutions). Keyboard: ArrowDown opens and focuses first link, Tab walks links, Escape closes and restores focus to trigger.
  - Mobile drawer navigation: accessible drawer dialog with focus trap, body scroll lock, Escape dismiss, and collapsible `MobileServicesAccordion`.
  - Responsive verification: 0 horizontal overflow across 360x740, 768x1024, 1440x900. Turnstile navigation preserved.
- **M11-5 — Reusable Service Detail Page (/services/[slug]) [DONE]**:
  - Modular section architecture: decomposed `/services/[slug]/page.tsx` from 280 lines to 191 lines ($\le 300$, removed from `fileSizeGuard` allowlist). Created 11 dedicated server components in `apps/web/src/components/services/detail/`.
  - Placeholder & honesty guards (`lib/contentGuards.ts`): all bracketed editorial tokens (e.g. `[TO BE WRITTEN BY OWNER]`, `[COMPANY_NAME]`) are filtered out. Empty arrays and all-placeholder sections return `null`, eliminating orphaned headings and empty containers.
  - Breadcrumb honesty (Amendment 1): group crumb rendered as plain text `<span>` without `href`, eliminating 404s to non-existent group routes.
  - WhyPartnerSection (Amendment 2): queries raw settings directly via `getPublicSettings()` (never `lib/fallbacks.ts`). Hides on 404, API failure, fallback data, or when < 2 real items remain after filtering placeholders. Tested across all 5 states in `whyPartnerSection.test.tsx`.
  - Real data structured data (Amendment 3): safely serialized via `safeJsonLd` (Unicode-escaping `<`, `>`, `&`). Emits `BreadcrumbList`, `Service`, and conditional `FAQPage` (only when $\ge 1$ real FAQ).
  - Placeholder SEO handling (Amendment 6): when service overview is placeholder-only, emits `robots: { index: false, follow: false }`.
  - Visual & responsive layout: verified clean reading column with desktop sticky sidebar card (`#inquire`) and collapsible mobile hero CTA across 1440x900, 768x1024, and 360x740 with 0 horizontal overflow.
  - File size compliance: allowlist in `fileSizeGuard.test.ts` shrank from 7 to 5 files; all modified and created files strictly $\le 300$ lines.
- **M12-1 — Company & Resources Mega Menus [DONE]**:
  - Typed data definitions (`apps/web/src/lib/navMenus.ts`): structured `companyMenu` and `resourcesMenu` definitions with 6 items each, non-null routes validated against route tree and anchors, null routes flagged `comingSoon`, iconKeys constrained to `@site/shared` iconKey set, zero forbidden claims.
  - Careers & internship wording: added welcome sentence for internship enquiries in `apps/web/src/app/company/page.tsx` under `#careers`.
  - Reusable presentation panel (`StandardMegaMenuPanel.tsx`): 12-column grid layout with cream featured card and 2x3 items grid. Coming-soon items rendered as `<div aria-disabled="true">` with no `href`/`tabindex`, WCAG AA compliant muted text (4.5:1), and soft-blue `Coming soon` badge.
  - Multi-menu desktop navigation state (`useMegaMenuState.ts`, `DesktopNav.tsx`): activeMenu state `'services' | 'company' | 'resources' | null`. Only one panel open at a time, 150ms hover close debounce, 300ms click shield, keyboard ArrowDown skips coming soon to focus first real link, Escape closes and restores focus to that menu's trigger, outside click and blur dismiss.
  - Mobile drawer accordions (`MobileNavAccordion.tsx`, `MobileMenu.tsx`): generalized accordion primitive powering Services, Company, and Resources with >= 44px touch targets. Coming soon items rendered as static text with badge, excluded from focus trap.
  - Playwright E2E suite (`mega-menu-company-resources.spec.ts`): verified hover/click open, single open panel enforcement, link navigation and hash anchoring, coming-soon non-focusable behavior, keyboard-only flow, and zero CSP violations.
- **M12-2 — Our Products Page & Catalog [DONE]**:
  - Typed data layer (`apps/web/src/lib/products.ts` & `productIcons.ts`): structured products schema and 25 icon mappings from `lucide-react`, supporting statuses `available`, `beta`, `in-development`, and `null` (unpublished).
  - Products page (`apps/web/src/app/products/page.tsx` & `components/products/*`): responsive cards grid (1 col mobile, 2 tablet, 3 desktop) with soft-blue round icon containers, WCAG AA compliant status badges, and contextual CTAs ("Contact us" vs "Book a demo").
  - Shipped empty state & SEO guard: when 0 products are published, displays honest notice "Product details are being finalized." with direct contact CTA, applies `noindex, nofollow`, and dynamically omits `/products` from `sitemap.xml`.
  - Contact prefill: `/contact?product=<slug>` validates against allowlisted slugs in `products.json`, prefilling the message with `"I'm interested in {product name}."` while maintaining Turnstile verification and zero CSP violations.
  - Data-driven menu activation: Company mega menu and mobile drawer automatically switch "Our Products" from non-link "Coming soon" to live `/products` link when `getPublishedProducts().length > 0`.
  - Non-developer documentation: created `docs/PRODUCTS_CONTENT.md` detailing status fields, automatic behavior, truthfulness rules, concept rewording instructions, and deployment workflow.
- **M12-3 — Downloads Page (Infrastructure; Catalog Starts EMPTY) [DONE]**:
  - Implemented catalog data layer (`apps/web/src/content/downloads.json` and `apps/web/src/lib/downloads.ts`) with strict path traversal validation, allowlisted file extensions (.pdf, .txt, .md, .csv, .zip, .docx), real `fs.statSync` size derivation, and prohibition of unmeasured download counts.
  - Implemented pure filter function `apps/web/src/lib/filterDownloads.ts` with AND logic across search query, category chips, and file type select.
  - Built `/downloads` page (`apps/web/src/app/downloads/page.tsx`) with eyebrow, H1, neutral intro, polite `aria-live` counter, responsive 2-column card grid, plain download links with `download` attribute, and honest empty state ("Downloads are being prepared.") with Contact link.
  - Search engine guards: marked `noindex, nofollow` and excluded from `sitemap.xml` when 0 downloads are available; automatically indexable when >= 1 download is present.
  - Dynamic navigation wiring: `buildResourcesMenu(availableDownloads)` in `apps/web/src/lib/navMenus.ts` activates Downloads in the Resources mega-menu when downloads exist, or keeps it as "Coming soon" when empty.
  - Authored operator guide `docs/DOWNLOADS_CONTENT.md` with pre-publish checklist and rebuild instructions.
- **M12-3.3 — Admin-Managed Downloads (Upload, Publish, Unpublish) [DONE]**:
  - Migrated downloads from static JSON catalog to MongoDB collection (`Download`) and admin-managed workflow.
  - Streaming file upload via vetted `busboy` streaming parser with magic bytes inspection (%PDF-, PK, valid UTF-8 without NUL bytes), 10 MB limit, and SHA-256 calculation.
  - File storage in `UPLOADS_DIR` (default `./data/uploads`) using cryptographically random UUID names; public file serving via `GET /api/v1/public/downloads/:slug/file` with `attachment` and `nosniff` headers.
  - Admin UI (`/downloads`): table with status badges and actions, creation modal with auto-slug, upload modal with client validation and security warning banner, publish/unpublish and delete confirmation dialogs.
  - Public `/downloads` page and Resources mega-menu powered by public API endpoints with automatic cache revalidation.
  - Deployment checklist notes: mount persistent volume for `UPLOADS_DIR`, include `UPLOADS_DIR` in backup snapshots, configure reverse-proxy body limit $\ge 10$ MB, and optional antivirus scanning hook.
- **M12-4 — Admin-Managed Blog [DONE]**:
  - Pure TypeScript Markdown parser (`packages/shared/src/markdown`): converts Markdown into typed AST with strict protocol/link validation (HTTPS, mailto, site-relative; rejects javascript, vbscript, data, hex tricks, control chars), heading IDs, table of contents generator, and reading time estimation (`Math.max(1, Math.ceil(words / 200))`).
  - Safe Markdown renderers (`SafeMarkdown` in `apps/web`, `MarkdownPreview` in `apps/admin`): AST to React elements without `dangerouslySetInnerHTML`.
  - Data model and streaming upload (`apps/api`): `Post` model with indexes on slug, status, category, tags, and publishedAt. Cover upload with busboy streaming parser (max 2 MB), magic bytes check (PNG, JPEG, WebP), UUID filename in `UPLOADS_DIR`, mandatory alt text ($\le 160$).
  - Admin API & UI (`/api/v1/admin/blog` & `/blog`): CRUD, cover upload/remove, publish/unpublish, delete. Protected by auth, session, CSRF, Admin Origin, rate limits, and audit logs. Revalidates `'/'`, `'/blog'`, `'/sitemap.xml'`, and `'/blog/:slug'`.
  - Public API & Web (`/api/v1/public/blog`, `/blog`, `/blog/[slug]`): list published posts with pagination and category filtering; detail view with single H1, breadcrumbs, reading time, cover image, table of contents (when $\ge 3$ H2s), SafeMarkdown body, contact CTA, Article JSON-LD with nonce; honest empty state with `noindex, nofollow` when 0 published posts.
  - Dynamic navigation wiring: Resources mega-menu dynamically updates "Blog" link to `/blog` when published posts exist, or maintains "Coming soon" when empty.
  - Authoring guidelines: created `docs/BLOG_CONTENT.md`.
- **M12-5 — Admin-Managed Newsroom [DONE]**:
  - Shared Zod schemas, constants, and URL security validators (`packages/shared/src/schemas/newsroom.ts`, `constants.ts`): enforces strict HTTPS URL scheme, domain syntax, private IP / loopback / userinfo blocking, and category/severity definitions.
  - Data model & API routes (`apps/api`): `NewsItem` Mongoose model with unique index on normalized `sourceUrl`, admin CRUD routes with CSRF, auth, Origin, rate limit, and audit logging (`/api/v1/admin/newsroom`), and public feed route (`/api/v1/public/newsroom`) supporting category filters and pagination.
  - Web feed & navigation wiring (`apps/web`): responsive `/newsroom` page with category filters, honest empty state with `noindex, nofollow` when 0 items published, external link accessibility (`target="_blank"`, `rel="noopener noreferrer nofollow"`, sr-only tab indicator), and dynamic Resources mega-menu activation when published items exist.
  - Admin UI (`apps/admin`): newsroom dashboard table, responsive modal with client-side Zod validation, publish/unpublish and delete confirmation dialogs, and navigation shell integration.
  - Cache revalidation & SEO: HMAC-verified revalidation for `'/'`, `'/newsroom'`, and `'/sitemap.xml'`.
  - Content guidelines: created `docs/NEWSROOM_CONTENT.md`.
- **M12-6 — Admin-Managed Testimonials [DONE]**:
  - Shared schemas & validation (`packages/shared/src/schemas/testimonials.ts`): `quote` (20-500 chars, no brackets/placeholders), `authorName` (<=80 chars, required unless anonymous), `authorRole`, `organization`, `anonymous` (redacts authorName on public endpoints), `permissionConfirmed` (mandatory for publishing), `permissionNote` (internal reference, required if permission confirmed, never exposed publicly), `featured` (max 3 published featured allowed simultaneously), `sortOrder`, `status`.
  - API model & routes (`apps/api`): `Testimonial` Mongoose model, admin routes with auth, session, CSRF, Origin, rate limiting, and audit logging (`/api/v1/admin/testimonials`), and public endpoint (`GET /api/v1/public/testimonials`) with service filtering and sort order.
  - Web page & Home section (`apps/web`): `/testimonials` with service filter chips, quote cards, and honest empty state (`noindex, nofollow`); dynamic Home featured section rendered only when $\ge 1$ featured published testimonial exists; Company mega menu dynamically activates Testimonials link when $\ge 1$ published exists; cache revalidation for `'/'`, `'/testimonials'`, and `'/sitemap.xml'`.
  - Admin UI (`apps/admin`): management table, responsive modal with live preview and anonymous toggle, publish/unpublish/delete confirmation dialogs, and shell navigation integration.
  - Testing & Docs: unit tests in shared, api, admin, web; Playwright E2E lifecycle test; smoke tests updated; created `docs/TESTIMONIALS_CONTENT.md`.

## M11-6 — Launch-Readiness Pass [DONE]
- Fixed audit log race condition in `adminLeadsExportAbort.test.ts` via bounded poll.
- Handled client-aborted CSV export streams at `warn` level without stack traces.
- Overrode `ip-address` to 10.7.4 in `pnpm-workspace.yaml` resolving quadratic regex DoS.
- Replaced marketing claim in `apps/web/src/config/site.ts` with honest neutral description.
- Executed placeholder and honesty sweep across all packages; verified guarded fallback states.
- Audited 10 public routes with Lighthouse mobile & desktop (all $\ge 90$ performance, a11y, best practices, SEO).
- Consolidated 17-item pre-flight deployment checklist in `docs/DEPLOYMENT_CHECKLIST.md`.

## M12-7 — 15-Product Portfolio Catalog [DONE]
- Populated `apps/web/src/content/products.json` with the owner's 15-product portfolio.
- Configured exact names, categories, and draft one-sentence descriptions with `isDraftDescription: true` and honest status `in-development`.
- Built client-side filtering with search (name, category, description) and 7 category group filter chips (`AI Security`, `Threat Intelligence`, `Security Operations`, `Incident Response & Forensics`, `Risk & Vulnerability`, `Endpoint & Data Protection`, `Cloud Security`) plus `All`.
- Updated `ProductCard` to match `ServiceCard` visual styling (soft-blue icon, category badge, typography, hover transitions, and `Enquire about this product` CTA linking to `/contact?product=<slug>`).
- Added "Need a Custom Solution?" section with CTA to `/contact`.
- Activated `/products` in `sitemap.xml`, dynamic metadata (`robots: { index: true, follow: true }`), and Company mega menu active link.
- Created `docs/PRODUCTS_CONTENT.md` documenting draft copy for owner review.
- Added comprehensive unit and E2E suites verifying responsive layouts (360x740, 1440x900) with zero CSP violations.

## M12-8 — Structured Sections on Service Detail Page & Admin Editors [DONE]
- Extended shared Zod schemas (`packages/shared`) and Mongoose model (`apps/api`) with structured sections: `benefits`, `methodology`, `whyPartner`, and structured `deliverables` with backward compatibility for legacy strings.
- Enforced strict character bounds, plain-text sanitization, and placeholder rejection on publish (`[TO BE WRITTEN BY OWNER]`).
- Updated API routes (`apps/api`) to handle, validate, map, and audit log structured sections.
- Refined public service detail page (`apps/web`): Hero with small "Service" eyebrow and "Talk to Our Expert" CTA, "Benefits of <Service>", "Our Methodology" (01..0N), "Why Partner With Us" (2-col desktop), "What You Will Receive" (3-col checklist cards). Sections only render when >= 1 real item exists. Fallback sample services show none of the new sections. Responsive layout with no horizontal overflow at 360px.
- Built accessible repeatable-row form editors (`apps/admin`) with character counters, add/remove/reorder buttons, field-level error mapping, and automatic Next.js cache revalidation.
- Authored exemplar structured content in `docs/SERVICE_PAGE_CONTENT.md`.
- Added unit and Playwright E2E lifecycle tests verifying admin input, publish flow, revalidation, 360px and 1440px viewports, zero CSP violations, and 404 reversion on unpublish.

## M12-9 — Admin-Managed Gallery [DONE]
- Shared Zod schemas (`packages/shared`): `GalleryItemSchema`, `PublicGalleryItemSchema`, `CreateGalleryItemSchema`, `UpdateGalleryItemSchema`, `GalleryFilterQuerySchema`, and `validateGalleryPublishReadiness`. Fields: `title` (3-80), `caption` (0-200), `altText` (10-160, required to publish), `category` enum (`company-events`, `team`, `office`, `training-workshops`, `other`), `itemDate` (ISO YYYY-MM-DD), `sortOrder`, `status` (`draft` | `published`), `image` metadata (`storedName`, `ext`, `mime`, `sizeBytes`, `sha256`, `width`, `height`, `alt`), `showsPeople`, `peoplePermissionConfirmed`, and internal-only `peoplePermissionNote` (max 300 chars, never in public API).
- Image processing and metadata stripping (`apps/api/src/lib/galleryImage.ts`): pure Node.js buffer manipulation (<= 300 lines). JPEG marker parser strips APP1 (Exif & XMP), APP13 (Photoshop/IPTC), and COM comments while preserving EXIF orientation tag 0x0112 (if 2-8) via a clean synthetic minimal APP1. Stored dimensions reflect swapped display dimensions for orientation 5-8. PNG strips `eXIf`, `tEXt`, `zTXt`, `iTXt`, `tIME`. WebP strips `EXIF` and `XMP ` chunks and clears matching VP8X flags. Limits enforced: max 2MB, longest side >= 200px, max 40MP or 8000px per side.
- Mongoose model `GalleryItem` (`apps/api`): indexed on `status`, `category`, `sortOrder`, `createdAt`.
- API endpoints (`apps/api`): Admin routes (requireAuth, session, CSRF, Origin check, rate limit, audit log) for list, create, update, image upload/delete, publish, unpublish, and delete (unlinks file). Public GET-only routes `/api/v1/public/gallery` and `/api/v1/public/gallery/:id/image` with validated query params (returning 400, never 500). Next.js on-demand revalidation on mutate.
- Public `/gallery` page (`apps/web`): Hero ("Gallery", honest copy), category filter chips, responsive 3/2/1 grid (desktop 3 cols, tablet 2 cols, mobile 1 col) with uniform 4:3 crop (`object-cover`, loading="lazy" except first row), photo caption, accessible Lightbox dialog (`role="dialog"`, `aria-modal="true"`, focus trap, Esc closes and returns focus to clicked trigger, ArrowLeft/ArrowRight navigate, body scroll lock, photo counter). Empty state shows honest message, contact button, `robots: noindex`, and is omitted from `sitemap.xml`. Populated state makes Company menu and mobile drawer "Gallery" an active link.
- Admin UI (`apps/admin`): Gallery catalog table, status badges, search and category/status filter dropdowns, modal with image preview and upload, `showsPeople` + `peoplePermissionConfirmed` checkboxes, publish/unpublish/delete modals. Added to sidebar under Content.
- Testing & Documentation: Unit tests across all packages; Playwright E2E lifecycle test (`e2e/tests/gallery-lifecycle.spec.ts`) at 360 and 1440 viewports; operator guide `docs/GALLERY_CONTENT.md`; deployment checklist updated.

## Optional Post-Launch Enhancements
- **Company menu — Testimonials** (`/company#testimonials` or `/testimonials`): needs verified client testimonials from owner; when ready, update href in `lib/navMenus.ts` from null to route and add to sitemap if indexable.
- **Resources menu — Cyber Security Webinar** (`/resources/webinar` or `/webinars`): needs webinar schedule and recording content; when ready, update href in `lib/navMenus.ts` and add sitemap entry.
- **Resources menu — Discussion Forums**: needs forum platform decision and integration; when ready, update href in `lib/navMenus.ts`.
- **Blog enhancements — RSS / Atom feed** (`/blog/rss.xml`): auto-generate XML feed of published posts for RSS subscribers.
- **Scheduled publishing**: automated background cron or webhook triggering publish transition when `publishAt` dates arrive for blog posts and news items.

## M10 — Deployment readiness
Do: Dockerfiles, production compose or deployment config, CI pipeline (typecheck, lint, test, audit), backup and restore instructions, production env checklist, DNS/email checklist (SPF, DKIM, DMARC), runbook (rotate secrets, create/revoke admin, restore backup), seed production in draft mode.
Accept: staging deployment works end to end; restore from backup tested once; checklist signed off by owner.
Note: set PRIVACY_POLICY_VERSION, real Turnstile keys, Resend sender domain verification (SPF/DKIM/DMARC), and verify ADMIN_ORIGIN and CORS headers on staging.
Note (Docker & Fonts): the Docker build needs network egress for next/font/google, or switch to next/font/local with committed .woff2 files.
Note (security.txt): owner must confirm, fill in, and extend security.txt contact and expiry before launch.
Note (HSTS Preload): Strict-Transport-Security in apps/web/src/proxy.ts currently omits 'preload'. Submitting the domain to the HSTS preload list and adding 'preload' to the header requires owner approval first before launch.
Note (Release Build): set RELEASE_BUILD=1 during production web deployment builds. Release builds must use the real NEXT_PUBLIC_* values because they are inlined into the client bundle; never ship a bundle built with the dummy values.

## Known API debt
- SafeUser has no MFA/invite status; no resend/revoke invite endpoint; users have no revision
- re-auth failure counter is shared across invite/reset-mfa/change-password so UI cannot show attempts left; invite email delivery failure is not reported and the address cannot be re-invited (409)
