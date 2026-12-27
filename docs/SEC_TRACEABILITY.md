# Security Traceability Matrix (M4 completion)

This document maps the security requirements defined in `SECURITY.md` (up to Milestone 4) to their exact implementation files, functions, and corresponding test coverage.

## A. Authentication and Sessions

| ID | Requirement | Implementation File & Line/Function | Test File |
|---|---|---|---|
| **SEC-001** | First admin CLI (TTY guard), MFA required, enrollment token. | `apps/api/src/scripts/createAdmin.ts` (`main()`)<br>`apps/api/src/routes/admin/auth.ts` (`/login`, `/mfa/enroll/initiate`)<br>`apps/admin/src/pages/EnrollPage.tsx`<br>`apps/admin/src/pages/users/MfaTokenModal.tsx` | `apps/api/src/tests/authM4b.test.ts`<br>`apps/admin/src/tests/authFlows.test.tsx` |
| **SEC-002** | Passwords hashed with argon2id. IP rate limit before hashing. Fail closed on proxy IP. | `apps/api/src/lib/password.ts` (`hashPassword`)<br>`apps/api/src/routes/admin/auth.ts` (IP middleware, `/login`)<br>`apps/api/src/middleware/rateLimiter.ts` | `apps/api/src/tests/authM4a.test.ts`<br>`apps/api/src/tests/authM4b.test.ts` |
| **SEC-003** | MFA TOTP mandatory, 10 recovery codes (Crockford), replay protection, atomic budgets. | `apps/api/src/routes/admin/auth.ts` (`/mfa/verify`, `/mfa/enroll/confirm`)<br>`apps/api/src/lib/totp.ts`<br>`apps/admin/src/pages/EnrollSetupPage.tsx`<br>`apps/admin/src/pages/RecoveryCodesPage.tsx`<br>`apps/admin/src/pages/LoginPage.tsx` | `apps/api/src/tests/authM4b.test.ts`<br>`apps/admin/src/tests/authFlows.test.tsx` |
| **SEC-004** | TOTP secrets encrypted at rest (AES-256-GCM), CLI TTY pipeline leak prevention. | `apps/api/src/lib/crypto.ts` (`encrypt`, `decrypt`)<br>`apps/api/src/scripts/createAdmin.ts`<br>`apps/api/src/scripts/reissueEnrollment.ts` | `apps/api/src/tests/authM4b.test.ts` |
| **SEC-005** | Login returns generic error, dummy hash comparison, audit flooding prevention. | `apps/api/src/routes/admin/auth.ts` (`/login`) | `apps/api/src/tests/authM4a.test.ts` |
| **SEC-006** | Lockout check before verification, progressive delay, IP limit 20/15m, grace retry (E11000). | `apps/api/src/routes/admin/auth.ts` (`/login`)<br>`apps/api/src/services/throttle.ts`<br>`apps/api/src/middleware/rateLimiter.ts` | `apps/api/src/tests/authM4a.test.ts`<br>`apps/api/src/tests/authM4b.test.ts` |
| **SEC-007** | Custom session store, `__Host-` prefix, limits, `isActive` verified on every request. | `apps/api/src/services/session.ts`<br>`apps/api/src/middleware/auth.ts` (`createSessionResolver`) | `apps/api/src/tests/authM4a.test.ts`<br>`apps/api/src/tests/authM4b.test.ts` |
| **SEC-008** | CSRF Origin matching, custom header token `X-CSRF-Token`, timingSafeEqual. | `apps/api/src/middleware/csrf.ts`<br>`apps/admin/src/api/client.ts` | `apps/api/src/tests/authM4a.test.ts`<br>`apps/admin/src/tests/client.test.ts`<br>`apps/admin/src/tests/authFlows.test.tsx` |
| **SEC-009** | Sensitive actions require `currentPassword`, 3 failures destroys session. | `apps/api/src/routes/admin/auth.ts` (`/change-password`)<br>`apps/api/src/routes/admin/users.ts` (`/invite`, `/reset-mfa`)<br>`apps/admin/src/pages/ProfilePage.tsx`<br>`apps/admin/src/pages/users/InviteUserModal.tsx`<br>`apps/admin/src/pages/users/ResetMfaControl.tsx` | `apps/api/src/tests/authM4b.test.ts`<br>`apps/admin/src/tests/authFlows.test.tsx`<br>`apps/admin/src/tests/userInvite.test.tsx`<br>`apps/admin/src/tests/userResetMfa.test.tsx` |
| **SEC-010** | Password change / MFA reset / deactivate destroys active sessions. | `apps/api/src/routes/admin/auth.ts` (`/change-password`)<br>`apps/api/src/routes/admin/users.ts`<br>`apps/admin/src/pages/ProfilePage.tsx` | `apps/api/src/tests/authM4b.test.ts`<br>`apps/admin/src/tests/authFlows.test.tsx` |
| **SEC-011** | Email alerts on sensitive actions and 10 failures/hr ceiling deduplicated. | `apps/api/src/routes/admin/auth.ts`<br>`apps/api/src/routes/admin/users.ts`<br>`apps/api/src/services/throttle.ts`<br>`apps/admin/src/pages/users/InviteUserModal.tsx` | `apps/api/src/tests/authM4b.test.ts` |

## B. Authorization

| ID | Requirement | Implementation File & Line/Function | Test File |
|---|---|---|---|
| **SEC-020** | Admin routes require session, MFA, and role. | `apps/api/src/middleware/auth.ts`<br>`apps/api/src/routes/admin/*.ts`<br>`apps/admin/src/pages/settings/SiteNotificationsForm.tsx` (admin-only lead recipients, never public) | `apps/api/src/tests/authM4a.test.ts`<br>`apps/api/src/tests/adminGroups.test.ts`<br>`apps/api/src/tests/adminServicesRead.test.ts`<br>`apps/api/src/tests/adminServicesWrite.test.ts`<br>`apps/api/src/tests/adminReorder.test.ts`<br>`apps/admin/src/tests/settingsEditor.test.tsx` |
| **SEC-021** | No mass assignment of role/status. | `packages/shared/src/schemas/users.ts`<br>`apps/api/src/routes/admin/users.ts` | `apps/api/src/tests/authM4b.test.ts` |
| **SEC-022** | Admin cannot deactivate self or last admin. | `apps/api/src/routes/admin/users.ts` (`PATCH /:id`)<br>`apps/admin/src/pages/users/UserStatusControl.tsx`<br>`apps/admin/src/api/users.ts` | `apps/api/src/tests/authM4b.test.ts`<br>`apps/admin/src/tests/clientUsers.test.ts`<br>`apps/admin/src/tests/usersList.test.tsx`<br>`apps/admin/src/tests/userStatus.test.tsx`<br>`apps/admin/src/tests/userStatusErrorsAndSafety.test.tsx` |
| **SEC-023** | Automated route-table test asserting 401/403 for middleware. | `apps/api/src/tests/authM4a1.test.ts` (`Automated route-table test`) | `apps/api/src/tests/authM4a1.test.ts` |

## C. Input handling

| ID | Requirement | Implementation File & Line/Function | Test File |
|---|---|---|---|
| **SEC-030** | All inputs validated with Zod .strict(), max lengths enforced, optimistic concurrency via If-Match. | `packages/shared/src/schemas/*.ts`<br>`packages/shared/src/primitives.ts`<br>`apps/api/src/routes/admin/services.ts`<br>`apps/api/src/routes/admin/groups.ts`<br>`apps/api/src/routes/admin/team.ts`<br>`apps/api/src/routes/admin/faqs.ts`<br>`apps/admin/src/api/client.ts`<br>`apps/admin/src/api/team.ts`<br>`apps/admin/src/api/faqs.ts`<br>`apps/admin/src/api/leads.ts`<br>`apps/admin/src/api/leadsExport.ts`<br>`apps/admin/src/pages/ServicesPage.tsx`<br>`apps/admin/src/pages/GroupsPage.tsx`<br>`apps/admin/src/pages/ServiceFormPage.tsx`<br>`apps/admin/src/pages/SettingsEditorPage.tsx`<br>`apps/admin/src/pages/settings/*.tsx`<br>`apps/admin/src/pages/TeamPage.tsx`<br>`apps/admin/src/pages/team/*.tsx`<br>`apps/admin/src/pages/FaqsPage.tsx`<br>`apps/admin/src/pages/faqs/*.tsx`<br>`apps/admin/src/pages/LeadsPage.tsx`<br>`apps/admin/src/pages/leads/*.tsx`<br>`apps/admin/src/pages/LeadDetailPage.tsx` | Implemented + tested (`apps/api/src/tests/m6aVerification.test.ts`, `apps/api/src/tests/adminServicesWrite.test.ts`, `apps/api/src/tests/adminGroups.test.ts`, `apps/admin/src/tests/client.test.ts`, `apps/admin/src/tests/services.test.tsx`, `apps/admin/src/tests/groups.test.tsx`, `apps/admin/src/tests/serviceForm.test.tsx`, `apps/admin/src/tests/settingsEditor.test.tsx`, `apps/admin/src/tests/clientTeam.test.ts`, `apps/admin/src/tests/teamList.test.tsx`, `apps/admin/src/tests/teamForm.test.tsx`, `apps/admin/src/tests/teamConcurrency.test.tsx`, `apps/admin/src/tests/teamFlow.test.tsx`, `apps/admin/src/tests/clientFaqs.test.ts`, `apps/admin/src/tests/faqsList.test.tsx`, `apps/admin/src/tests/faqForm.test.tsx`, `apps/admin/src/tests/faqConcurrency.test.tsx`, `apps/admin/src/tests/faqLifecycle.test.tsx`, `apps/admin/src/tests/faqFlow.test.tsx`, `apps/admin/src/tests/clientLeads.test.ts`, `apps/admin/src/tests/clientLeadsContracts.test.ts`, `apps/admin/src/tests/clientLeadsDeleteExport.test.ts`, `apps/admin/src/tests/leadsList.test.tsx`, `apps/admin/src/tests/leadDetail.test.tsx`, `apps/admin/src/tests/leadConcurrency.test.tsx`, `apps/admin/src/tests/leadNotes.test.tsx`, `apps/admin/src/tests/leadDetailErrors.test.tsx`, `apps/admin/src/tests/leadDelete.test.tsx`, `apps/admin/src/tests/leadExport.test.tsx`) |
| **SEC-031** | NoSQL injection prevention: no req.body/query in Mongoose filters, sanitizeFilter, $expr with literal search. | `apps/api/src/routes/public/*.ts`<br>`apps/api/src/routes/admin/services.ts`<br>`apps/api/src/routes/admin/groups.ts` | Implemented + tested (`apps/api/src/tests/m6aVerification.test.ts`, `apps/api/src/tests/adminServicesRead.test.ts`, `apps/api/src/tests/publicLeads.test.ts`) |
| **SEC-032** | Mass assignment prevention via explicit field whitelists. Status and category protected. | `apps/api/src/routes/admin/services.ts`<br>`apps/api/src/routes/admin/groups.ts`<br>`apps/api/src/lib/mappers.ts` | Implemented + tested (`apps/api/src/tests/m6aVerification.test.ts`, `apps/api/src/tests/adminServicesWrite.test.ts`) |
| **SEC-033** | Reject HTML tags in text fields via strict tag detection. | `packages/shared/src/primitives.ts`<br>`apps/api/src/routes/public/leads.ts`<br>`apps/api/src/routes/admin/*.ts` | Implemented + tested (`apps/api/src/tests/publicLeads.test.ts`, `packages/shared/src/index.test.ts`) |
| **SEC-034** | Body size limit 100 kb. Reject unexpected content types. | `apps/api/src/app.ts`<br>`apps/api/src/middleware/contentType.ts` | Implemented + tested (`apps/api/src/tests/contentType.test.ts`) |
| **SEC-035** | CSV export neutralizes formula injection. Cells starting with =,+,-,@ or with leading whitespace/control/invisible characters prefixed with apostrophe; RFC 4180 quoting; UTF-8 BOM. Rate limited to 5 per 10 minutes. | `apps/api/src/lib/csv.ts` (`escapeCsvCell`)<br>`apps/api/src/routes/admin/leads.ts` (`GET /export.csv`)<br>`apps/admin/src/api/leadsExport.ts`<br>`apps/admin/src/pages/leads/LeadExportButton.tsx` | Implemented + tested (`apps/api/src/tests/adminLeadsExport.test.ts`, `apps/admin/src/tests/clientLeadsDeleteExport.test.ts`, `apps/admin/src/tests/leadExport.test.tsx`) |
| **SEC-036** | No file uploads in v1. No SSRF surface. | `apps/api/src/routes/public/leads.ts`<br>`apps/api/src/app.ts` | Implemented + tested (`apps/api/src/tests/publicLeads.test.ts`) |

## D. Contact form / abuse

| ID | Requirement | Implementation File & Line/Function | Test File |
|---|---|---|---|
| **SEC-040** | Cloudflare Turnstile verified server-side on every lead submission. | `apps/api/src/services/captcha.ts`<br>`apps/api/src/routes/public/leads.ts` | Implemented + tested (`apps/api/src/tests/captcha.test.ts`, `apps/api/src/tests/publicLeads.test.ts`) |
| **SEC-041** | Honeypot field plus rate limits (5/hour/IP, 20/day/IP). | `apps/api/src/middleware/leadRateLimiter.ts`<br>`apps/api/src/routes/public/leads.ts` | Implemented + tested (`apps/api/src/tests/leadRateLimiter.test.ts`, `apps/api/src/tests/publicLeads.test.ts`) |
| **SEC-042** | Consent checkbox required and stored with policy version/timestamp. | `apps/api/src/routes/public/leads.ts`<br>`apps/api/src/models/Lead.ts` | Implemented + tested (`apps/api/src/tests/publicLeads.test.ts`) |
| **SEC-043** | Raw IP never stored. Store salted HMAC only. | `apps/api/src/routes/public/leads.ts`<br>`apps/api/src/lib/crypto.ts` | Implemented + tested (`apps/api/src/tests/publicLeads.test.ts`) |
| **SEC-044** | Leads auto-expire after retention limit via TTL index. | `apps/api/src/models/Lead.ts`<br>`apps/api/src/routes/public/leads.ts` | Implemented + tested (`apps/api/src/tests/publicLeads.test.ts`, `apps/api/src/tests/indexes.test.ts`) |
| **SEC-045** | Email notification sanitization (strip CR/LF, escape HTML). | `apps/api/src/services/mailer.ts`<br>`apps/api/src/routes/public/leads.ts` | Implemented + tested (`apps/api/src/tests/mailerTransport.test.ts`, `apps/api/src/tests/publicLeads.test.ts`) |

## E. Transport, headers, CORS

| ID | Requirement | Implementation File & Line/Function | Test File |
|---|---|---|---|
| **SEC-050** | HTTPS only. HSTS max-age 1 year, includeSubDomains. | `apps/api/src/app.ts` (helmet config) | Planned in M9 |
| **SEC-051** | Public site CSP with nonces. | Planned in M7 | No test yet |
| **SEC-052** | Admin app CSP. | `docs/ADMIN_HOSTING.md` (production reverse proxy / static host CSP: default-src 'none', script-src 'self', style-src 'self', font-src 'self', img-src 'self' data:, connect-src 'self' &lt;API_ORIGIN&gt;, base-uri 'none', form-action 'self', frame-ancestors 'none'), `apps/admin/index.html` (meta tags: robots, referrer no-referrer), `apps/admin/src/tests/security.test.ts` (asserts no inline styles/scripts, no dangerouslySetInnerHTML, no hardcoded secrets), local QR code SVG, tokens-only AppShell and admin pages | `scripts/adminSmoke.ts` (`pnpm test:admin-smoke`)<br>`apps/admin/src/tests/security.test.ts`<br>`apps/admin/src/tests/authFlows.test.tsx`<br>`apps/admin/src/tests/dashboardAndAudit.test.tsx`<br>`apps/admin/src/tests/services.test.tsx`<br>`apps/admin/src/tests/groups.test.tsx`<br>`apps/admin/src/tests/serviceForm.test.tsx`<br>`apps/admin/src/tests/teamFlow.test.tsx`<br>`apps/admin/src/tests/faqFlow.test.tsx`<br>`apps/admin/src/tests/leadDetailErrors.test.tsx` |
| **SEC-053** | Security headers: nosniff, Referrer-Policy, Permissions-Policy, COOP. | `apps/api/src/app.ts` (helmet config) | Planned in M9 |
| **SEC-054** | API uses helmet with explicit config. Remove X-Powered-By. | `apps/api/src/app.ts` | Planned in M9 |
| **SEC-055** | CORS allowlist exact origins only. Credentials only for ADMIN_ORIGIN. | `apps/api/src/middleware/cors.ts` | Planned in M9 |
| **SEC-056** | Admin pages & API responses: Cache-Control no-store, robots noindex. Token in URL stripped via history.replaceState, never logged or stored. In-memory data fetching only (no storage writes). | `docs/ADMIN_HOSTING.md` (Cache-Control no-store on index.html and SPA fallback, X-Robots-Tag noindex, nofollow), `apps/api/src/app.ts` (no-store), `apps/admin/index.html` (robots meta, no-referrer), `apps/admin/src/pages/EnrollPage.tsx`, `apps/admin/src/pages/AcceptInvitePage.tsx`, `apps/admin/src/hooks/useApiQuery.ts`, and all admin pages | `scripts/adminSmoke.ts` (`pnpm test:admin-smoke`)<br>`apps/admin/src/tests/security.test.ts`<br>`apps/api/src/tests/cors.test.ts`<br>`apps/admin/src/tests/authFlows.test.tsx`<br>`apps/admin/src/tests/dashboardAndAudit.test.tsx`<br>`apps/admin/src/tests/services.test.tsx`<br>`apps/admin/src/tests/groups.test.tsx`<br>`apps/admin/src/tests/serviceForm.test.tsx`<br>`apps/admin/src/tests/teamFlow.test.tsx`<br>`apps/admin/src/tests/faqFlow.test.tsx`<br>`apps/admin/src/tests/leadDetailErrors.test.tsx` |

## F. Secrets, config, dependencies

| ID | Requirement | Implementation File & Line/Function | Test File |
|---|---|---|---|
| **SEC-060** | No secrets in repo/logs. .env files git-ignored. | Implemented (repo-wide) | N/A |
| **SEC-061** | Environment validated at boot with Zod. Boot fails on invalid. | `apps/api/src/config/env.ts` | Planned in M9 |
| **SEC-062** | Lockfile committed. pnpm audit runs in CI. | Planned in M10 | N/A |
| **SEC-063** | Dependabot/Renovate configured. | Planned in M10 | N/A |
| **SEC-064** | Generic errors to clients. Stack traces only in server logs. | `apps/api/src/middleware/error.ts` | Planned in M9 |

## G. Logging, audit, monitoring

| ID | Requirement | Implementation File & Line/Function | Test File |
|---|---|---|---|
| **SEC-070** | Audit log for every action, append-only. Long text fields recorded as field names only. | `apps/api/src/services/audit.ts`<br>`apps/api/src/routes/admin/*.ts`<br>`apps/admin/src/pages/AuditLogsPage.tsx`<br>`apps/admin/src/pages/ServicesPage.tsx`<br>`apps/admin/src/pages/GroupsPage.tsx` | `apps/api/src/tests/authM4b.test.ts`<br>`apps/api/src/tests/adminGroups.test.ts`<br>`apps/api/src/tests/adminServicesWrite.test.ts`<br>`apps/admin/src/tests/dashboardAndAudit.test.tsx`<br>`apps/admin/src/tests/services.test.tsx`<br>`apps/admin/src/tests/groups.test.tsx` |
| **SEC-071** | Logs redact passwords, cookies, tokens, secrets, MFA data. DTO omits ipHash/userAgent. Text-only escaping in viewer. | `apps/api/src/lib/logger.ts`<br>`apps/api/src/routes/admin/auditLogs.ts`<br>`apps/admin/src/pages/AuditLogsPage.tsx` | `apps/api/src/tests/adminDashboardAudit.test.ts`<br>`apps/admin/src/tests/dashboardAndAudit.test.tsx` |
| **SEC-072** | Health endpoint reveals nothing about versions/internals. | `apps/api/src/routes/health.ts` | Planned in M9 |

## H. Public-site hygiene

| ID | Requirement | Implementation File & Line/Function | Test File |
|---|---|---|---|
| **SEC-080** | /.well-known/security.txt with contact & expiry. | `apps/web/src/app/.well-known/security.txt/route.ts` | `apps/web/src/tests/seoAndSecurityTxt.test.ts` |
| **SEC-081** | Privacy policy and Terms pages. | `apps/web/src/app/privacy/page.tsx`<br>`apps/web/src/app/terms/page.tsx` | `apps/web/src/tests/staticAndContactPages.test.tsx`<br>`apps/web/src/tests/seoAndSecurityTxt.test.ts`<br>`scripts/smokeTest.ts` |
| **SEC-082** | No third-party scripts except Turnstile. Fonts/assets self-hosted. Turnstile CSP routes enforced via AppLink full-document reload wrapper. | `apps/web/src/lib/routes.ts`<br>`apps/web/src/proxy.ts`<br>`apps/web/src/components/AppLink.tsx`<br>`apps/web/src/app/contact/page.tsx`<br>`apps/web/src/app/services/[slug]/page.tsx` | `apps/web/src/tests/routesAndCsp.test.tsx`<br>`apps/web/src/tests/staticAndContactPages.test.tsx`<br>`apps/web/src/tests/appLink.test.tsx`<br>`e2e/tests/turnstile-navigation.spec.ts`<br>`scripts/smokeTest.ts` |
| **SEC-083** | Outbound links use rel="noopener noreferrer". | `apps/web/src/components/layout/Footer.tsx` | `apps/web/src/tests/homeScanner.test.ts` |
| **SEC-084** | Email domain: SPF, DKIM, DMARC configured. | Planned in M10 | N/A |
