# ARCHITECTURE

## 1. Overview
```
Visitor ─► www.[DOMAIN]  (apps/web, Next.js, server-rendered)
              │ server-side fetch (public read endpoints)
              ▼
         api.[DOMAIN]  (apps/api, Express) ─► MongoDB
              ▲
Admin ─► admin.[DOMAIN] (apps/admin, React SPA) ── session cookie + CSRF token
```
- The public site reads published content from the API on the server (SSR/ISR) for SEO and speed.
- The contact form is posted from the browser directly to api.[DOMAIN]/api/v1/public/leads (CORS allows only https://www.[DOMAIN]).
- When an admin publishes or edits content, the API calls the web app's revalidation endpoint (server-to-server, HMAC-signed) so pages refresh.

## 2. Repository layout
```
/
├── AGENTS.md
├── .agents/ (rules, workflows)
├── docs/
├── apps/
│   ├── web/      Next.js App Router, Tailwind v4 (@theme), next/font (self-hosted Google fonts at build time)
│   │             - Request interception via src/proxy.ts (per-request CSP nonce, security headers)
│   │             - Server Component data fetching with Next.js persistent Data Cache (next: { tags, revalidate })
│   │             - On-demand revalidation webhook (POST /api/revalidate with HMAC-SHA256 signature)
│   │             - Fallback constants from docs/CONTENT.md on API outages (no stack traces, no secrets)
│   ├── admin/    React + Vite + Tailwind
│   └── api/      Express + Mongoose + Zod
├── packages/
│   └── shared/   Zod schemas, TS types, constants (roles, statuses, icon keys)
├── docker-compose.dev.yml   (MongoDB for development)
├── pnpm-workspace.yaml
└── .env.example files per app (never commit real .env)
```

## 3. API structure (apps/api/src)
```
config/        env validation (Zod), constants
middleware/    security (helmet, cors), rateLimit, auth, csrf, validate, error, requestId, audit
models/        Mongoose models
modules/       auth, services, groups, leads, content, team, faqs, users, audit  (routes + controller + service + tests)
lib/           logger (pino, redaction), mailer, turnstile, crypto, totp, revalidate
scripts/       createAdmin.ts, seed.ts
server.ts / app.ts
```
Rule: controllers parse and validate input and call services; services hold logic; only services touch models.

## 4. Environment variables (validate all at startup; app must refuse to boot if invalid)
API:
- NODE_ENV, PORT, MONGODB_URI
- SESSION_SECRET (min 32 chars), SESSION_COOKIE_NAME
- MFA_ENCRYPTION_KEY (32-byte, base64)
- WEB_ORIGIN (https://www.[DOMAIN]), ADMIN_ORIGIN (https://admin.[DOMAIN])
- TURNSTILE_SECRET_KEY
- EMAIL_PROVIDER_API_KEY, EMAIL_FROM, LEAD_NOTIFY_TO
- REVALIDATE_URL, REVALIDATE_SECRET
- IP_HASH_SALT
Web: NEXT_PUBLIC_SITE_URL, NEXT_PUBLIC_API_URL, NEXT_PUBLIC_TURNSTILE_SITE_KEY, API_INTERNAL_URL, REVALIDATE_SECRET, PRIVACY_POLICY_VERSION, SECURITY_CONTACT_EMAIL.
- In production runtime, all Web variables are strictly mandatory with zero defaults/fallbacks; missing or invalid variables cause the web server to fail at startup listing variable names only.
- When RELEASE_BUILD=1, the build script (apps/web/scripts/build.mjs) strictly requires real, valid variables and rejects all dummy placeholders. Release builds must use the real NEXT_PUBLIC_* values because they are inlined into the client bundle; never ship a bundle built with dummy values. When RELEASE_BUILD is not 1, the build script supplies safe schema-satisfying placeholder values for CI and local test builds. Before building the web app for local testing, set NEXT_PUBLIC_API_URL, API_INTERNAL_URL, and NEXT_PUBLIC_SITE_URL in apps/web/.env.local; otherwise forms post to build.internal. Also note that GET on an unsaved settings key returns 404 by design.
Admin: VITE_API_URL
Only variables prefixed NEXT_PUBLIC_ or VITE_ may reach the browser, and they must never be secrets.

### Per-Route Content Security Policy (CSP) & Turnstile Integration
- **Strict Default CSP**: All standard pages enforce strict nonce-based CSP (`script-src 'self' 'nonce-...'`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`). In production, CSP never includes `unsafe-inline` or `unsafe-eval`.
- **Exact Path Matcher (`shouldAllowTurnstile`)**: Defined as a pure function in `apps/web/src/lib/routes.ts`. Takes `request.nextUrl.pathname` and matches strictly:
  - Exact match `/contact`.
  - Exact match `/services/<slug>` where `<slug>` satisfies `^[a-z0-9]+(?:-[a-z0-9]+)*$` and `length <= 100`.
  - Zero URL decoding (`decodeURIComponent`), zero normalization (`path.normalize`), zero case conversion (`toLowerCase`), and zero regex matching on the full path. All other routes fail closed (return `false`).
- **Conditional CSP Extension**: When `shouldAllowTurnstile` returns `true`, `src/proxy.ts` passes `allowTurnstile: true` to `buildCsp()`. This appends `https://challenges.cloudflare.com` to `script-src` and adds `frame-src https://challenges.cloudflare.com`. It does NOT add `https://challenges.cloudflare.com` to `connect-src` (Cloudflare only specifies connect-src for pre-clearance).
- **Server Script Injection with CSP Nonce**: The Turnstile script (`https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit`) is rendered by the Server Component of form pages using the per-request nonce obtained from `headers()`. The raw nonce is never passed to client components.
- **Server-to-Client Props Contract**: Client components never import server configuration (`config/env.ts`). Required values (`siteKey`, `apiOrigin`, and `contactEmail`) are read on the server (`webEnv` and `site.contact`) and passed into client components via props.
- **Resilience & Graceful Degradation**: If the site key is missing in development, a developer warning notice renders instead of the widget. In production runtime without a site key, the form displays a temporary unavailability banner without crashing or dispatching requests. If the script fails to load or is blocked (e.g. adblocker) after 8 seconds, a polite fallback notice informs the user while keeping the form usable.

## 5. Sessions and cookies
- Server-side sessions stored in MongoDB (sessions collection). Cookie holds only an opaque session id.
- Cookie: HttpOnly, Secure, SameSite=Strict, host-only (no Domain attribute), name from env.
- Idle timeout 30 minutes, absolute timeout 8 hours. Session id regenerated on login and on privilege changes. MFA resets trigger a security fallback that deletes all active sessions of the target user.
- Account lockout timers (LoginThrottle) apply identically across standard login, TOTP verification, and recovery code usage.
- State-changing requests require header X-CSRF-Token (token bound to session) AND a valid Origin header.
- Note on Domain Topology & Dev Proxy: `admin.[DOMAIN]` and `api.[DOMAIN]` must share a registrable domain and must not be hosted on public-suffix platform domains (e.g., vercel.app, onrender.com) so that SameSite=Strict cookies are sent on cross-subdomain requests. In local development, the Vite dev server uses a local proxy (`/api` -> `http://localhost:4000`) so all browser requests to the API are same-origin (`http://localhost:5173`). Vite's `changeOrigin: true` setting rewrites the `Host` header to `localhost:4000` but preserves the browser `Origin: http://localhost:5173`; hence, `ADMIN_ORIGIN="http://localhost:5173"` in `apps/api/.env`.
- Admin Client Architecture:
  - Base URL: Relative `/api/v1` routes in dev and when served under unified reverse proxy; configurable via `VITE_API_URL` when decoupled.
  - Credentials: Every API request passes `credentials: 'include'`.
  - Lazy CSRF: `GET /admin/auth/csrf` is fetched upon login/session start and cached in memory. Automatically attached as `X-CSRF-Token` header on mutating methods (`POST`, `PUT`, `PATCH`, `DELETE`). If `CSRF_INVALID` (403) occurs, the token is refreshed once and the request is retried once.
  - Concurrency: Conditional mutating endpoints send `If-Match: "<revision>"`. Responses return `ETag: "<revision>"`.
  - Session Expiry: 401 `UNAUTHENTICATED` triggers an `onUnauthenticated` callback exactly once, redirecting to `/login` with an expiration notice. Credential endpoints (`/login`, `/mfa/verify`, `/mfa/enroll/initiate`, `/mfa/enroll/start`, `/mfa/enroll/confirm`, `/accept-invite`) are exempted from triggering this global redirect.
  - Token-in-URL Handling: If `/accept-invite?token=...` or `/enroll?token=...` carries a token, the component reads it once into component state, then immediately strips it from the address bar using `history.replaceState(null, '', window.location.pathname)`. Tokens are never written to `localStorage`, `sessionStorage`, cookies, or logged. To prevent leaking the token through external links or subresource loads, `apps/admin/index.html` specifies `<meta name="referrer" content="no-referrer">`.
- Production Security Headers Note (M10):
  - Because `apps/admin` is a compiled static Single Page Application (SPA), HTTP response headers on HTML/asset routes cannot be set by client-side code.
  - In Milestone M10, the static hosting environment (e.g., Cloudflare Pages, Nginx, Caddy, or S3/CloudFront) must be explicitly configured to serve `index.html` with:
    - Strict CSP (SEC-052): `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://api.[DOMAIN]; frame-ancestors 'none'; base-uri 'none'; form-action 'self';` (never allow `unsafe-eval` or third-party script CDNs).
    - No-cache & robots headers (SEC-056): `Cache-Control: no-store, max-age=0, must-revalidate`, `Pragma: no-cache`, `X-Robots-Tag: noindex, nofollow`.

## 6. Caching
- Public GET responses: Cache-Control suitable for ISR; Next.js revalidates on demand via the signed webhook, with a fallback revalidate of 1 hour.
- Admin API responses: Cache-Control: no-store.

## 7. Logging and monitoring
- pino JSON logs with request id. Redact: password, cookie, authorization, token, secret, mfa fields.
- Never log request bodies of auth or lead endpoints.
- Health endpoint: GET /api/v1/health (no sensitive info).

## 8. Deployment (assumption, hosting provider undecided)
Docker images per app, reverse proxy with TLS, managed MongoDB (e.g. Atlas) or a hardened self-hosted instance with auth and network restrictions, automated backups, CI running typecheck, lint, test, dependency audit, and secret scanning.

### Planned CI Pipeline (Milestone M10)
- Automated blocking secret scanning on all commits and pull requests using `gitleaks git --verbose` (or TruffleHog) scanning the complete git tree history to prevent leaked credentials or API keys.
- Monorepo linting, strict TypeScript typechecking, Vitest unit/integration test suites with isolated MongoDB instances, and Playwright end-to-end tests.
- Database role-based access control (RBAC): In Milestone M10, database RBAC should grant the production database user insert-only permissions on the `auditlogs` collection (read/write on other collections, but strictly no `update` or `delete` privileges on `auditlogs`) to enforce append-only audit immutability at the database engine level (SEC-070).

### Runbook: Emergency Recovery from Total Admin Lockout (Milestone M10)
If all administrators become simultaneously locked out (e.g. consecutive failed login attempts, forgotten passwords, or lost MFA authenticator devices):
1. **Option A (CLI Unlock Procedure)**:
   Access the production host container/terminal with secure shell (SSH) or direct console access. Execute the administrative unlock CLI script (implemented in M10):
   ```bash
   pnpm admin:unlock --email <admin_email>
   ```
   This script verifies terminal TTY presence, resets `failedAttempts` to 0, clears `lockUntil`, resets MFA enrollment if requested (`--reset-mfa`), and generates a temporary emergency one-time setup code. The invocation is recorded in `auditlogs` as an authenticated CLI action.
2. **Option B (Direct Database Admin Operation)**:
   In a disaster recovery scenario where the API runtime is inaccessible:
   - A DBA connects to MongoDB with privileged administrative credentials over TLS.
   - Run the operational update query:
     ```javascript
     db.users.updateOne(
       { email: "<admin_email>" },
       { $set: { failedAttempts: 0, lockUntil: null, mfaEnrolled: false } }
     );
     ```
   - Insert an emergency manual entry into `auditlogs` detailing the intervention, DBA identity, timestamp, and ticket ID.
   - Force an immediate mandatory password rotation and TOTP enrollment upon the subsequent login.

## 9. Decisions log
| Decision | Choice | Reason |
|---|---|---|
| Public site framework | Next.js | SEO and speed |
| Admin framework | React + Vite | No SEO need, simpler |
| Styling | Tailwind CSS v4 (@theme tokens in CSS) | Zero-config CSS theme tokens, official Vite & Next.js plugins |
| Auth | Server-side sessions + TOTP MFA | Easy revocation, smaller attack surface than JWT in browser |
| Password hashing | argon2id (RFC 9106 Option 2: m=64 MiB, t=3, p=4) | Current best practice ([RFC 9106](https://www.rfc-editor.org/rfc/rfc9106.html#section-7.4), [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#argon2id)). Configurable via `ARGON2_MEMORY_COST`, `ARGON2_TIME_COST`, `ARGON2_PARALLELISM`. Concurrency bounded by `Argon2Queue` (`ARGON2_MAX_CONCURRENT=4`). **Note**: Argon2 parameters must be re-benchmarked directly on the target production host hardware in Milestone M10 to ensure login hash duration remains within the target range (~300–500ms) under production CPU limits. |
| Libuv thread pool size | `UV_THREADPOOL_SIZE=16` recommended | Native `node-argon2` delegates hashing to libuv's worker thread pool (`Napi::AsyncWorker`). With `ARGON2_MAX_CONCURRENT=4` and parallelism `p=4`, 4 concurrent hashing tasks saturate libuv's default 4 threads, starving file I/O (`fs`), DNS lookups (`dns.lookup`), and crypto RNG (`crypto.randomBytes`). `UV_THREADPOOL_SIZE` must be set in the process environment prior to Node.js boot. |
| Spam protection | Cloudflare Turnstile + honeypot + rate limit | Privacy-friendlier than alternatives |
| Email | Resend (via thin adapter so it can be swapped) | Simple API |
| Uploads | None in v1 | Removes a large attack surface |
| Rich text | None. Plain text fields and arrays only | Avoids stored XSS |
| Shared package consumption | Source export condition (`"source" -> ./src/index.ts`) for dev/test; `tsc` build (`"types" -> ./dist/index.d.ts`, `"default" -> ./dist/index.js`) for production | `@site/shared` package.json exports `"source"` for TypeScript configs (`customConditions: ["source"]`), `tsx --conditions=source`, Vitest/Vite (`resolve.conditions: ['source']`), and Next.js `transpilePackages` so dev and test work out-of-the-box without requiring a pre-build step. For production runtime (`node apps/api/dist/server.js`), compiled Node resolves the `"default"` condition to `./dist/index.js` (and type checkers without the source condition resolve `"types"` to `./dist/index.d.ts`), populated by running `pnpm build`. |
| Rate limit store | Memory store in dev/test (`RATE_LIMIT_STORE=memory`); persistent shared store required by M5 | Single-instance development and unit/integration tests use fast in-memory rate limiting with zero external dependencies. A persistent shared store (e.g. rate-limit-mongo or Redis) must be selected and configured no later than Milestone M5 when public lead submission endpoints and multi-instance readiness are required. |
| HTTP server timeouts | Configurable via env: `SERVER_KEEP_ALIVE_TIMEOUT` (default 5s), `SERVER_HEADERS_TIMEOUT` (default 31s), `SERVER_REQUEST_TIMEOUT` (default 32s) | Configured on Node.js `http.Server` ([Node.js HTTP Server docs](https://nodejs.org/docs/latest-v24.x/api/http.html#serverheaderstimeout)). Per project convention (not stated in Node docs), `headersTimeout` must strictly exceed `keepAliveTimeout` to prevent race conditions during keep-alive socket reuse. In production deployment (M10), `keepAliveTimeout` must exceed the upstream load balancer / reverse proxy idle timeout to avoid 502 Bad Gateway errors caused by backend sockets closing prematurely. |
