# SECURITY REQUIREMENTS

Each item has an ID. Milestones in TASKS.md reference these IDs. A milestone is not done until its SEC items are implemented AND tested (automated test where possible, otherwise a written manual check in the milestone summary).
Reference standards: OWASP Top 10, OWASP ASVS (Level 2 target), OWASP Cheat Sheet Series. If unsure about a detail, consult the current OWASP cheat sheet; do not invent.

## A. Authentication and sessions
- SEC-001 No public signup. First admin is created via CLI (`pnpm admin:create`), which prints a one-time MFA enrollment token. Other admins only via invite (single-use token, hashed in DB, 24h expiry), which transitions directly into pending enrollment. First-login MFA enrollment takeover defense: an account without enrolled MFA cannot use normal login (`/admin/auth/login`). Enrollment happens only via the one-time enrollment token, stored hashed (SHA-256), expiring, and consumed atomically at `enroll/confirm`. Re-issuance supported via `pnpm admin:reissue-enrollment` (TTY guard, audit log).
- SEC-002 Passwords hashed with argon2id. Minimum 12 characters. Reject passwords found in a small common-password list. No composition rules beyond that. Argon2 queue DoS defense: IP rate limit applied before the hashing queue, plus a per-IP in-flight concurrency cap.
- SEC-003 MFA (TOTP) mandatory for every admin before any admin endpoint works. Enrollment occurs strictly via one-time enrollment token, consumed at confirm. 10 one-time recovery codes formatted as 16 Crockford Base32 characters (`XXXX-XXXX-XXXX-XXXX`, 80 bits entropy), normalized (uppercase, strip hyphens, Crockford mapping) before HMAC, hashed with dedicated `RECOVERY_CODE_HMAC_KEY`. Consumed via atomic conditional update; alert admins via email when a recovery code is used. TOTP replay protection: `lastAcceptedTimeStep` defaults to 0; updated with conditional write (`$or: [{ 'mfa.lastAcceptedTimeStep': 0 }, { 'mfa.lastAcceptedTimeStep': { $lt: step } }]`). Also set at enrollment confirm to prevent replaying enrollment code at login. MFA limits: max 5 attempts per pending session (session destroyed immediately on 5th failure), plus an atomic per-user failure counter across sessions (progressive delay: 3 failures: 1 min, 4: 2 min, 5: 5 min, 6+: 15 min; counter resets on success or when last failure is older than 1 hour; requests during an active lock return 429 Retry-After without incrementing count or extending lock duration).
- SEC-004 TOTP secrets encrypted at rest (AES-256-GCM, AAD = userId). Key from env, never in code. Pending enrollment secret in temporary sessions also encrypted with AES-256-GCM helper (AAD = userId), never plaintext in the session.
- SEC-005 Login returns the same generic error for unknown email, wrong password, inactive user, and unenrolled accounts. Use a dummy hash comparison to equalize timing. Distributed throttling via `LoginThrottle` collection (key = HMAC of normalized email, TTL index, atomic upsert `$inc` only on failure) treats existing and non-existing emails identically.
- SEC-006 Lockout & Throttling: Check `lockedUntil` in `LoginThrottle` BEFORE password verification; if locked, fail immediately. Lock condition matches `lockedUntil: null` OR `lockedUntil <= now` (allowing re-lock after expiry). Compute progressive delay from atomic attempts result: 0m (attempts 1-2), 1m (3), 2m (4), 4m (5), 8m (6), max 15m (7+), keyed on HMAC of email + IP subnet using `THROTTLE_SALT`. Higher per-email alert ceiling (10 failures/hr across all IPs) alerts admins without locking out the account globally (preventing DoS). Alert emails deduplicated to at most 1 per account per hour. Gracefully retry concurrent upsert duplicate-key errors (`E11000`). IP rate limits: split into a strict limiter of 20 requests per 15 min on sensitive auth entrypoints (`/login`, `/mfa/verify`, `/mfa/enroll/initiate`, `/mfa/enroll/confirm`, `/accept-invite`, `/change-password`), and a lenient limiter of 120 requests per 15 min for authenticated read endpoints (`/me`, `/csrf`, `/sessions`) and `/logout`. Audit policy: record audit log on first failure per window and on each lockout state transition only.
- SEC-007 Sessions: Server-side custom Mongoose session store. Cookie holds a 256-bit random id (43 base64url characters, validated via regex before hashing); database stores `SHA-256(sessionId)`. A separate random `publicId` is used for session listing and revocation. One helper for set and clear using computed cookie name (`__Host-` prefix in production) with identical attributes (HttpOnly, Secure, SameSite=Strict, path=/). Session lifetimes: 5 min for pending_mfa, 10 min for pending_enrollment, 30 min idle (with `lastSeenAt` write throttled to 1/min in DB), 8 h absolute. Session caps: max 3 pending sessions per user (replaces oldest), max 10 authenticated sessions per user (replaces oldest). Regenerate session id on login, on MFA success, on password change. Logout destroys the server session. On every authenticated request, verify user exists and `isActive === true` (SEC-007 and SEC-020).
- SEC-008 CSRF: Require `Origin` header exactly equal to `ADMIN_ORIGIN` on every state-changing admin request (POST, PUT, PATCH, DELETE), including `/admin/auth/login`. Requests with missing Origin or mismatched Origin are rejected with 403 FORBIDDEN. `Sec-Fetch-Site` alone is NOT sufficient. For authenticated requests, a custom header token bound to the session (`X-CSRF-Token`) is computed deterministically as `HMAC-SHA256(sessionIdHash + ':' + userId, SESSION_SECRET)`, never stored in MongoDB, and validated via constant-time comparison (`timingSafeEqualStrings`). Effect of rotating `SESSION_SECRET`: immediately invalidates all issued client-side CSRF tokens without terminating active sessions in MongoDB; clients transparently fetch a fresh CSRF token via `GET /admin/auth/csrf` on their next session touch or 403 CSRF_INVALID response.
- SEC-009 Sensitive actions (invite admin, reset MFA, change password) require `currentPassword` in the request body, verified each time through the Argon2 queue (replacing `reauthAt`). Failed attempts increment user reauth failure counter; 3 failures destroys the current session.
- SEC-010 Changing password invalidates user's other sessions. Resetting MFA or deactivating an account immediately deletes ALL active sessions for that user. Emergency unlocking via `pnpm admin:unlock` CLI (TTY guard, validated env, audit log).
- SEC-011 Email alert to all active admins on: new admin invited, MFA reset, password changed, recovery code used, and failed login threshold (10 failures/hr across IPs, deduplicated to 1 per account per hour).

## B. Authorization
- SEC-020 Every admin route passes through authenticate -> requireMfa -> requireRole middleware. Deny by default; routes are opt-in public, not opt-out private. On every request, user existence and `isActive === true` is verified; deactivation immediately revokes active sessions.
- SEC-021 No endpoint accepts role, isActive, status, or ownership fields from the client unless that field is the explicit purpose of the endpoint and checked.
- SEC-022 Admin cannot deactivate self or the last active admin.
- SEC-023 Automated route-table test: walk the Express router, enumerate every /admin route, and assert 401 without a session and 403 without MFA verification, ensuring any route added later is covered automatically.


## C. Input handling
- SEC-030 All inputs (params, query, body, headers used) validated with Zod .strict(). Reject unknown fields. Enforce max lengths from DATA_MODEL.md. Optimistic concurrency enforced on mutating resource requests via If-Match revision header (quoted integer).
- SEC-031 NoSQL injection: never pass req.body/req.query objects into Mongoose filters. Build filters from validated primitives. Enable Mongoose sanitizeFilter. Test with payloads like {"$gt":""} on login and search.
- SEC-032 Mass assignment: explicit field whitelists for every create/update. Service `status` is never accepted from clients in create or update bodies (created as draft; modified only via publish/unpublish endpoints). Service `category` is immutable after creation and rejected in update bodies.
- SEC-033 All content fields are plain text. Reject HTML tags in text fields using strict tag detection (matches `<\/?[a-zA-Z][^>]*>` and unclosed `<script`). Admin-authored content strictly rejects tags. For the public lead "message" field, angle brackets are permitted (allowing text such as "budget < 5 lakh and > 2 lakh" or code comparisons), while control characters and bidirectional overrides remain strictly rejected; the message is treated as untrusted text, never rendered with innerHTML/dangerouslySetInnerHTML, and escaped in emails. Never use dangerouslySetInnerHTML or innerHTML with stored data.
- SEC-034 Body size limit 100 kb. Reject unexpected content types.
- SEC-035 CSV export neutralizes formula injection (see API_SPEC and `escapeCsvCell` in `apps/api/src/lib/csv.ts`). Any cell whose probe (after stripping leading whitespace, control characters, or invisible/zero-width characters: U+200B, U+200C, U+200D, U+2060, U+FEFF, U+00AD) starts with `=`, `+`, `-`, or `@`, or whose original string starts with TAB (0x09) or CR (0x0D), is prefixed with a single quote. Numbers become text for safety (e.g. -5 becomes "'-5"). RFC 4180 quoting wraps strings containing double quotes, commas, CR, or LF in double quotes with doubled inner quotes.
- SEC-036 No file uploads in v1. No server-side URL fetching from user input (no SSRF surface).

## D. Contact form / abuse
- SEC-040 Cloudflare Turnstile verified server-side on every lead submission. Fail closed (503 SERVICE_UNAVAILABLE on Cloudflare network failure, timeout, or malformed response; 400 CAPTCHA_FAILED on verification failure). In production only, the response hostname must match the host of WEB_ORIGIN. Cloudflare test keys are rejected in production (cannot start with "1x0000", "2x0000", or "3x0000"). To protect visitor privacy, do not send remoteip to Cloudflare.
- SEC-041 Honeypot field (website) plus persistent fixed-window rate limits using MongoDB atomic counters (5 per hour and 20 per day per IP identity: IPv4 exact, IPv6 /48). 10-minute duplicate window keyed on HMAC-SHA256(email + normalized message). Honeypot and duplicate submissions both return silent 201 with no lead or notifications saved.
- SEC-042 Consent checkbox required and stored with policy version and timestamp.
- SEC-043 Raw IP never stored. Store salted HMAC only.
- SEC-044 Leads auto-expire after [RETENTION_MONTHS] via TTL index.
- SEC-045 Email notification content is plain text only. Subject is a constant string ("New website enquiry"). Every interpolated visitor value is sanitized (strip control characters, preserve \n, strip \r to prevent header injection). Reply-To is set to the lead's validated email address. Never include raw IP, ipHash, or userAgent in the notification body.

## E. Transport, headers, CORS
- SEC-050 HTTPS only. HSTS: max-age at least 1 year, includeSubDomains (preload only after owner approves). In production, Strict-Transport-Security: max-age=31536000; includeSubDomains.
- SEC-051 Public site CSP & request interception:
  Interception file: `apps/web/src/proxy.ts` (Next 16 convention) generates a cryptographically secure 16-byte base64 nonce (`crypto.getRandomValues`). The nonce is attached to request headers (`x-nonce`) and stripped from response headers.
  Directives (built via pure function `buildCsp({ nonce, isDev, apiOrigin })`):
  - default-src 'self'
  - script-src 'self' 'nonce-<n>' 'strict-dynamic' (dev mode adds 'unsafe-eval' for React fast refresh; no 'unsafe-inline' and no 'unsafe-eval' in production)
  - style-src 'self' 'nonce-<n>'
  - img-src 'self' data:
  - font-src 'self'
  - connect-src 'self' <apiOrigin: parsed origin scheme+host+port from NEXT_PUBLIC_API_URL>
  - frame-ancestors 'none'
  - object-src 'none'
  - base-uri 'self'
  - form-action 'self'
  Turnstile origins (`https://challenges.cloudflare.com`) are deferred to M7b on the Contact page only, not globally.
- SEC-052 Admin app CSP: same style, without Turnstile, connect-src limited to the API origin.
- SEC-053 Security headers: X-Content-Type-Options: nosniff, Referrer-Policy: strict-origin-when-cross-origin, Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), Cross-Origin-Opener-Policy: same-origin. `poweredByHeader: false` in `next.config.ts` ensures `X-Powered-By` is omitted.
- SEC-054 API uses helmet with explicit config. Remove X-Powered-By.
- SEC-055 CORS: allowlist exact origins only. Credentials allowed only for ADMIN_ORIGIN on /admin routes. /public/leads allows only WEB_ORIGIN. No wildcard, no reflecting arbitrary Origin.
- SEC-056 Admin pages and /admin API responses: Cache-Control: no-store. Admin pages: X-Robots-Tag: noindex, nofollow.

## F. Secrets, config, dependencies
- SEC-060 No secrets in repo, client bundles, logs, or error messages. .env files are git-ignored. Provide .env.example with dummy values.
- SEC-061 Environment validated at boot with Zod. Boot fails on missing or weak values (e.g. short SESSION_SECRET).
- SEC-062 Lockfile committed. pnpm audit (or equivalent) runs in CI and fails on high/critical.
- SEC-063 Dependabot or Renovate configured. Avoid unnecessary packages; justify each new dependency in the milestone summary.
- SEC-064 Errors to clients are generic. Stack traces only in server logs. NODE_ENV=production in prod.

## G. Logging, audit, monitoring
- SEC-070 Audit log for every action listed in DATA_MODEL.md. Append-only.
- SEC-071 Logs redact passwords, cookies, tokens, secrets, MFA data, and never include request bodies for auth and lead endpoints.
- SEC-072 Health endpoint reveals nothing about versions or internals.

## H. Public-site hygiene
- SEC-080 /.well-known/security.txt with contact, expiry date, and preferred language. Owner fills the contact.
- SEC-081 Privacy policy and Terms pages exist before launch. Cookie notice only if non-essential cookies are used (aim for none).
- SEC-082 No third-party scripts except Turnstile. No trackers, no external fonts, no CDN CSS/JS. Fonts and assets self-hosted.
- SEC-083 Outbound links to external sites use rel="noopener noreferrer".
- SEC-084 Email domain: SPF, DKIM, DMARC configured before launch (deployment checklist).

## I. Verification before launch (M9)
- Automated tests cover SEC-005, 006, 008, 023, 030, 031, 032, 035, 041.
- Header scan of web, admin, api (securityheaders-style check). 
- OWASP ZAP baseline scan against a staging deployment.
  - **Completed (2026-10-23)**: Baseline passive scan executed via pinned Docker container `ghcr.io/zaproxy/zaproxy:stable` (digest `ghcr.io/zaproxy/zaproxy@sha256:5ccfff9a411743ab2615136a2edd7416bec9ce41572fa94e935df38c14adb2b6`) across Web, API, and Admin targets. Full findings and triage documented in [docs/SECURITY_SCAN_M9.md](docs/SECURITY_SCAN_M9.md).
- Manual checks: session fixation, session expiry, MFA bypass attempts, IDOR on /admin/*/:id, CORS with a foreign Origin, lockout behavior.
- Independent review by a second person or a second AI model using the /security-review workflow.

## J. Known Limitations & Production Infrastructure Hardening (Milestone M10)
### Known Limitations
1. **Sliding-window ceiling**: The failed-login ceiling is a sliding window.
2. **MFA lock DoS risk**: Anyone holding a valid password can keep an admin's MFA locked by repeated failures.
3. **Distributed subnet bypass**: The email+subnet login throttle can be bypassed by distributed attackers (mitigated by mandatory MFA and the planned Cloudflare Access/IP allowlist).
4. **Boundary burst in lead rate limiting**: Fixed-window lead limits allow a boundary burst of up to 2x across window boundaries.
5. **Duplicate-key race in Mongo IP limiter**: The existing Mongo IP limiter continues (fails open) on a duplicate-key race (E11000) at the first request of a window.
6. **Single notification dispatch**: Lead notification email is sent once, with no retry mechanism.
7. **getIpSubnet on compressed IPv6**: getIpSubnet (used by the admin login throttle) produced malformed keys for compressed IPv6; resolved in M6a using getIpIdentity for IPv6 while preserving IPv4 /24 compatibility.
8. **Audit-write failure rollback**: Audit-write failures are logged and do not roll back the mutation (no multi-document transactions on a standalone MongoDB).
9. **Check-then-delete race on group deletion**: A group can theoretically be deleted if a service references it concurrently between the reference check and the delete operation on a standalone MongoDB without transactions.
10. **CSV spreadsheet compatibility**: CSV formula neutralization is specifically tailored for Microsoft Excel and LibreOffice Calc; other spreadsheet software or specialized data import tools may have different formula trigger rules.
11. **Non-conditional reorder and lead notes**: Reorder operations (`/admin/services/reorder`) and lead notes append (`POST /admin/leads/:id/notes`) are not conditional on an optimistic concurrency `If-Match` revision (notes are append-only to prevent conflicting with concurrent lead status triage; service/group reorder operates as an atomic batch).
12. **Dynamic rendering due to CSP nonces**: Next.js App Router requires dynamic server-side rendering per request to generate and inject per-request script nonces. Mitigated by Next.js persistent Data Cache (`next: { revalidate: 3600, tags: [...] }`) on all backend API read fetches, ensuring backend API rate limits (120 req/min) are preserved under high visitor traffic.
13. **API outage fallback behavior**: If the internal API is unreachable, the public web server falls back to static content constants from `docs/CONTENT.md` without exposing internal errors or crashing.
14. **Revalidation webhook clock skew and shared secret**: Revalidation security relies on a shared `REVALIDATE_SECRET` (min 32 chars) and timestamp skew tolerance <= 300 s past and <= 60 s future. Out-of-sync system clocks exceeding these boundaries reject revalidation requests.
15. **Honeypot autofill silent drop**: honeypot autofill can silently drop a real lead if browser password or form autofill utilities automatically populate the hidden input field (`website`), resulting in a silent HTTP 201 response without persisting a lead. Mitigated via a meaningless DOM input id and name (`q_hx7`) containing no common keywords, no visible label text, off-screen absolute positioning, `aria-hidden="true"`, `tabIndex={-1}`, and `autoComplete="off"` (the JSON submission payload key remains `website`).
16. **Turnstile script third-party dependency & token single-use**: Turnstile is a third-party script and tokens are single-use; tokens expire after 300 seconds (5 minutes). Form lifecycle must clear the token on error, timeout, or expiry callbacks and upon completion of every submission attempt. A token is never reused across requests.
17. **Lead rate limiter precedence over CAPTCHA**: failed CAPTCHA attempts count against the lead rate limit because the limiter runs before CAPTCHA. In `POST /api/v1/public/leads`, the IP and daily/hourly rate limiters (`leadRateLimiter`) execute before the CAPTCHA verification step, consuming the visitor's rate-limit allowance (`5/hour`, `20/day`).

### Required Production Hardening (M10)
For defense-in-depth, Cloudflare Access (Zero Trust application tunnel) or strict corporate IP allowlisting must be deployed in front of the administrative interface (`admin.[DOMAIN]`) prior to production launch to restrict administrative access exclusively to authorized identities and networks.

## K. Administrator Recovery Path (Lost Authenticator)
If an admin loses access to their TOTP authenticator device, they must use one of the 10 one-time recovery codes issued during initial MFA enrollment. Recovery codes bypass the TOTP prompt. Upon successful login using a recovery code, the system immediately emails an alert to all active administrators. The admin should then navigate to their security settings and re-enroll in MFA to generate a new secret and invalidate the old one. If all recovery codes are lost, another active admin can reset their MFA via `PATCH /admin/users/:id/reset-mfa`. If the sole admin loses all credentials, the CLI utility `pnpm admin:unlock` can be run directly on the server to forcefully bypass MFA constraints.


