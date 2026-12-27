# API SPEC — base path /api/v1

## Conventions
- JSON only. Content-Type: application/json. Reject other types on write endpoints. Body size limit 100 kb.
- Success: { "data": ..., "meta"?: {...} }
- Error: { "error": { "code": "STRING_CODE", "message": "Human readable", "details"?: [...] } }
- Codes: 400 VALIDATION_ERROR, 400 CAPTCHA_FAILED, 401 UNAUTHENTICATED, 403 FORBIDDEN, 404 NOT_FOUND, 409 CONFLICT, 413 PAYLOAD_TOO_LARGE, 415 UNSUPPORTED_MEDIA_TYPE, 429 RATE_LIMITED, 500 INTERNAL (generic message, no stack trace), 503 SERVICE_UNAVAILABLE.
- Pagination: ?page=1&limit=20 (limit max 50). meta: {page, limit, total}.
- Every request gets an X-Request-Id.
- Every endpoint validates params, query, and body with Zod .strict().
- "Admin" endpoints require: valid session + mfaVerified + role check + CSRF token on POST/PUT/PATCH/DELETE.
- CSRF Origin check: Every state-changing request (POST, PUT, PATCH, DELETE) to `/admin/*`, including `/admin/auth/login`, strictly requires an `Origin` header exactly matching `ADMIN_ORIGIN`. Missing or mismatched Origin is rejected with 403 FORBIDDEN.
- Every authenticated request verifies that the user exists and `isActive === true`. Deactivating a user immediately revokes all of their active sessions.
- Rate limits are listed per group. Use 429 with Retry-After.

## Public endpoints (no auth) — /public
Rate limit: 120 req/min/IP for GET (enforced via in-memory rate limiter; no CORS headers).
| Method | Path | Description |
|---|---|---|
| GET | /public/groups | Groups with category and order (public shape: `{ slug, name, category, order }`) |
| GET | /public/services?category=&group= | Published services cards (`{ title, slug, category, group, summary, iconKey, order }`). `group` is a group SLUG; if `group` is present then `category` is required (else 400 VALIDATION_ERROR). Draft and unpublished services are strictly excluded. |
| GET | /public/services/:slug | Published service, all public fields + related services (cards of published services only). Draft and unknown slug return the identical 404 `{ error: { code: 'NOT_FOUND', message: 'Not found' } }`. |
| GET | /public/settings | ALLOWLIST only: `site.contact`, `site.social`, `home.hero`, `home.trustItems`, `home.engagement`, `company.story`. Never returns `site.notifications`. |
| GET | /public/team | Published team members |
| GET | /public/faqs?scope= | Published FAQs (`scope` validated against shared enum) |
| POST | /public/leads | Create a lead (see below) |
| GET | /health | { status: 'ok' } |

### POST /public/leads
Body: { name, email, company?, phone?, interestCategory, serviceSlug?, message, consent: true, turnstileToken, website }

Order of checks (D4):
1. **Origin middleware**: strictly requires `Origin` header exactly matching `WEB_ORIGIN` (rejects missing or wrong Origin with 403 FORBIDDEN).
2. **Strict body validation**: validates body with `PublicLeadSubmissionSchema.strict()` (rejects unknown fields or schema violations with 400 VALIDATION_ERROR).
3. **Persistent rate limit**: MongoDB atomic counters (`RateLimitCounter` collection with TTL), 5/hour and 20/day per IP identity (IPv4 exact, IPv6 /48). Exceeding limit returns 429 RATE_LIMITED with a positive integer `Retry-After` header.
4. **Honeypot check**: `website` field must be empty. If filled with non-empty text, returns silent 201 `{ data: { received: true } }` immediately without storing in DB, verifying captcha, or sending notifications.
5. **Turnstile verification**: server-side validation against Cloudflare siteverify (no `remoteip` sent). Verification failure -> 400 CAPTCHA_FAILED. Cloudflare unreachable, timeout, or malformed response -> 503 SERVICE_UNAVAILABLE.
6. **Published-service lookup**: if `serviceSlug` is provided, looks up service with `status: 'published'`. Unknown or draft slug returns identical 400 VALIDATION_ERROR.
7. **Duplicate check**: 10-minute duplicate check keyed on `HMAC-SHA256(THROTTLE_SALT, 'lead|dup|<email>|<normalized message>')`. If duplicate fingerprint exists within 10 minutes, returns silent 201 `{ data: { received: true } }` without storing duplicate lead or sending email.
8. **Save lead**: builds and saves Lead document. If save fails: releases duplicate key and passes error to next() (500 INTERNAL).
9. **Non-blocking email notification**: sends email asynchronously to `site.notifications.leadRecipients` when configured and valid, otherwise fallback to `LEAD_NOTIFY_TO`. Email send failures are logged and do not block or fail the HTTP response.
10. **Response**: 201 `{ data: { received: true } }`. Never echo stored data.

## Admin auth — /admin/auth
| Method | Path | Notes |
|---|---|---|
| GET | /admin/auth/csrf | Returns { csrfToken } for the current session |
| POST | /admin/auth/login | Body {email, password}. Origin must match ADMIN_ORIGIN. Accounts without enrolled MFA cannot use normal login (returns 401 INVALID_CREDENTIALS). Checks lockedUntil in LoginThrottle BEFORE password verification. If locked -> 401 generic failure. If not locked -> verifies password in Argon2 queue; on failure -> atomic $inc on LoginThrottle and applies lock delay if threshold reached. On success -> sets 256-bit session cookie in 'pending_mfa' stage (5-min lifetime), returns {mfaRequired: true}. Always identical 401 response and dummy hash timing for failed/unknown/inactive/unenrolled accounts. |
| POST | /admin/auth/mfa/enroll/initiate | Body {email, password, enrollmentToken}. Validates email, password via Argon2 queue, and token hash/expiry together. Does not consume token yet; allows up to 5 attempts per token with rate limiting and generic errors. Establishes short-lived 'pending_enrollment' session (10-min lifetime) |
| POST | /admin/auth/mfa/enroll/start | Pending-enrollment session only. Generates TOTP secret, encrypts with AES-256-GCM (AAD = userId) in session pendingEnrollmentSecretEnc. Returns {otpauthUri, secret} |
| POST | /admin/auth/mfa/enroll/confirm | Body {code}. Verifies TOTP code against pending secret. Atomically consumes enrollment token. Saves encrypted secret on user, marks mfa.enabled=true, sets mfa.lastAcceptedTimeStep to current step (preventing replay at login), generates 10 recovery codes (16 Crockford Base32 characters formatted XXXX-XXXX-XXXX-XXXX), saves HMAC-SHA256 hashes (RECOVERY_CODE_HMAC_KEY), promotes session to authenticated, regenerates session ID, returns {recoveryCodes} (shown once) |
| POST | /admin/auth/mfa/verify | Pending-mfa session only (5-min lifetime). Body {code} (6-digit TOTP or 16-char Crockford recovery code). Max 5 attempts per pending session; 5th failure destroys session immediately. Atomic per-user counter tracks failures across sessions, applying account lockout timers identically to TOTP and recovery code usage. On success: conditional write on lastAcceptedTimeStep ($or: [{lastAcceptedTimeStep: 0}, {lastAcceptedTimeStep: {$lt: step}}]) prevents TOTP replay; if recovery code used, consumes atomically and sends email alert. Promotes session to authenticated and regenerates session ID |
| POST | /admin/auth/logout | Destroys current session in database, clears cookie with __Host- prefix in production |
| GET | /admin/auth/me | Current user (id, name, email, role) |
| POST | /admin/auth/change-password | Body {currentPassword, newPassword}. Verifies currentPassword through Argon2 queue. Failed currentPassword checks increment user reauth failure counter (session destroyed after 3 failures). Invalidates all other sessions of user |
| POST | /admin/auth/accept-invite | Body {token, name, password}. Verifies one-time invite token, sets password, and establishes a pending-enrollment session directly |
| GET | /admin/auth/sessions | Returns list of own active sessions: [{publicId, ipHash, userAgent, createdAt, lastSeenAt, isCurrent}] |
| DELETE | /admin/auth/sessions/:publicId | Revokes specific session identified by its random publicId |

Limits & Throttling:
- Lockout check: Query LoginThrottle before password verification; if lockedUntil > now, fail immediately.
- Atomic increment: $inc attempts only upon authentication failure. Retry on concurrent upsert duplicate-key errors (E11000).
- Lock condition: Matches lockedUntil: null OR lockedUntil <= now (allowing re-lock after expiry).
- Progressive delay: Keyed on HMAC(email + '/' + ipSubnet, THROTTLE_SALT) with schedule: 0m (attempts 1-2), 1m (3), 2m (4), 4m (5), 8m (6), max 15m (7+).
- Account alert ceiling: 10 failed attempts across all IPs within 1 hour sends security alert email to all admins (deduplicated to at most 1 email per account per hour); does not lock account globally to avoid DoS.
- IP rate limit: 20 attempts per 15 min per IP applied before entering the Argon2 hashing queue, with per-IP in-flight concurrency cap.
- MFA verify limit: 5 attempts per pending session (destroyed on 5th failure), plus per-user cross-session atomic failure tracker.
- Session lifetimes: 5 minutes for pending_mfa, 10 minutes for pending_enrollment, 30 minutes idle (with lastSeenAt write throttled to 1/min in DB), 8 hours absolute.
- Sensitive action reauth: Failed currentPassword checks on invite, reset-mfa, and change-password are tracked per user; 3 failures destroys the session.
- Timing equalized with dummy hash comparison for unknown/inactive/unenrolled accounts. Atomic $inc upsert on LoginThrottle collection ensures identical database I/O.

## Admin resources — /admin (all require full admin auth)

### Optimistic Concurrency and Revisions (D1)
Mutating endpoints on documents with revisions require the client to send the current document revision in the `If-Match` request header formatted as a quoted decimal integer (e.g. `If-Match: "2"`).
- Missing or malformed `If-Match` header on a route that requires it: returns `428 PRECONDITION_REQUIRED` (`{ error: { code: 'PRECONDITION_REQUIRED', message: 'If-Match header is required' } }`).
- Mismatch between `If-Match` and current document revision: returns `409 CONFLICT` with message `"Document has been modified"`.
- Target document not found: returns `404 NOT_FOUND`.
- Successful mutations increment `revision` atomically via `$inc` and return the new revision in the mapped response DTO as well as in the `ETag: "<revision>"` response header.

### Services
- `GET /admin/services?status=&category=&q=`: Returns list capped at 200 items as `{ data: AdminServiceListItem[], meta: { total: number } }`. Query parameter `q` is a plain-text prefix/substring search (max 100 chars) implemented using `$expr` with `$indexOfCP` and `$toLower`, treating all special characters literally and never building a regex from user input.
- `POST /admin/services`: Creates a new service. Initial revision is 0. Services are always created in `'draft'` status (`status` is NEVER accepted from clients in the request body, returning 400 VALIDATION_ERROR if passed). `group` must exist and belong to the specified `category` (400). `relatedServices` accepts max 3 ids, all must exist, and cannot reference the service itself (400). `slug` must be unique across all services (409 CONFLICT).
- `GET /admin/services/:id`: Returns full service detail with `revision` and response header `ETag: "<revision>"`.
- `PATCH /admin/services/reorder`: Must be declared before `PATCH /admin/services/:id`. Body: `[{ id: string, order: number, group?: string }]`. Max 200 items; all `id`s must be unique and exist in DB; each target `group` must belong to that service's category. If any id is missing or group mismatches, the whole request is rejected with 400/404 before writing. Applied atomically via `bulkWrite`, incrementing `revision` on every touched document. Dispatches revalidation webhook for `/` and `/services`.
- `PATCH /admin/services/:id`: Requires `If-Match: "<revision>"`. Whitelisted fields only. `category` is immutable after creation and rejected in request body (400). `status` is NEVER accepted in update body (400). If `group` is updated, it must belong to the service's category. `slug` is immutable after first publish: attempting to change `slug` when `publishedAt !== null` returns `409 CONFLICT`. Increments `revision`. If the service is currently published, dispatches revalidation webhook for affected paths.
- `DELETE /admin/services/:id`: Requires `If-Match: "<revision>"`. Draft services only. Attempting to delete a published service returns `409 CONFLICT` ("Cannot delete a published service. Unpublish it first.").
- `POST /admin/services/:id/publish`: Requires `If-Match: "<revision>"`. Validates publish readiness BEFORE writing via `ServicePublishValidationSchema` (requires summary, at least one overview paragraph, valid group, valid iconKey; returns 400 VALIDATION_ERROR with field details if incomplete). Sets `status: 'published'`. Sets `publishedAt` to current timestamp only on the first publish (if previously null). Increments `revision`. Dispatches revalidation webhook for `['/', '/services', '/services/<slug>']`.
- `POST /admin/services/:id/unpublish`: Requires `If-Match: "<revision>"`. Sets `status: 'draft'`. Increments `revision`. Dispatches revalidation webhook for `['/', '/services', '/services/<slug>']`.

### Groups
- `GET /admin/groups`: Returns list capped at 200 items as `{ data: AdminServiceGroup[], meta: { total: number } }`, sorted by category then order.
- `POST /admin/groups`: Creates a new group (`name`, `slug`, `category`, `order`). Initial revision is 0. `slug` must be unique per `category` (409 CONFLICT).
- `PATCH /admin/groups/:id`: Requires `If-Match: "<revision>"`. `name` and `order` are editable. `category` and `slug` are immutable once any service references the group (returns 409 CONFLICT if attempted). Increments `revision`. Dispatches revalidation webhook for `/services`.
- `DELETE /admin/groups/:id`: Requires `If-Match: "<revision>"`. Blocked with `409 CONFLICT` while any service references the group. (The check-then-delete sequence has a known race condition on standalone MongoDB without transactions).

### Leads
- `GET /admin/leads`: Lists leads. Filters: `status`, `interestCategory`, `q` (substring search on `name`, `email`, `company`, `message` using no-regex `$indexOfCP` with `$ifNull`, max 100 characters), `from`, `to` (ISO dates, `from <= to`). Page and limit capped at 50 (default 20). Returns `{ data: AdminLeadListItem[], meta: { page, limit, total } }`. `AdminLeadListItem`: `{ id, createdAt, name, email, company, interestCategory, serviceTitleSnapshot, status, revision, noteCount }`.
- `GET /admin/leads/export.csv`: Declared BEFORE `/:id`. Accepts the same filters as the list (`status`, `interestCategory`, `q`, `from`, `to`), capped at 10,000 rows. Streamed via Mongoose `.lean().cursor({ batchSize: 100 })` honoring backpressure (`res.write` and `drain` event). Headers: `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="leads-export.csv"`, `Cache-Control: no-store`. Prefixes output with UTF-8 BOM (`\uFEFF`). Neutralizes formula injection using `escapeCsvCell` (SEC-035). Columns: `id, createdAt, name, email, company, phone, interestCategory, serviceTitleSnapshot, status, message, consentAcceptedAt, consentPolicyVersion, sourcePage`. Never includes `notes`, `ipHash`, or `userAgent`. Rate limited to 5 exports per 10 minutes per client IP identity. Client disconnect (`res.on('close')`) closes cursor and stops streaming. Database error after headers sent logs and destroys response. Awaits audit log entry recording filters used and row count (no personal values).
- `GET /admin/leads/:id`: Returns single lead detail DTO `{ data: AdminLeadDetail }` (adds `phone`, `message`, `consent`, `source.page`, `notes: [{authorId, text, at}]`, `expiresAt`, `revision`). Never returns `ipHash` or `userAgent`.
- `PATCH /admin/leads/:id`: Updates `status` only. Requires `If-Match: "<revision>"`. Increments `revision`. Returns `{ data: AdminLeadDetail }` with new `ETag`.
- `POST /admin/leads/:id/notes`: Appends a note. Body: `{ text: string (1-1000) }`. Appends `{ authorId: req.user._id, text, at: new Date() }`. Maximum 100 notes per lead (enforced atomically in conditional Mongo filter `'notes.99': { $exists: false }`). Does NOT require `If-Match` and does NOT bump `revision`. Returns `{ data: AdminLeadDetail }`.
- `DELETE /admin/leads/:id`: Requires `If-Match: "<revision>"`. Deletes lead.
- Lead audit entries: Lead email is NEVER logged or audited in plaintext; recorded as `emailHash = HMAC-SHA256(THROTTLE_SALT, 'lead-email|' + normalizedEmail)`. Status changes record `from`/`to` status. Notes append records `{ field: 'note.added' }` without note text.

### Content
- **Settings**:
  - `GET /admin/settings`: Returns all stored setting keys as `{ data: Record<SettingKey, unknown> }`. Stored values are parsed with their respective schema; invalid stored values are omitted and the key name logged, never failing the request.
  - `GET /admin/settings/:key`: Key validated with `SettingKeySchema` (unknown key -> 400). Returns `{ data: { key, value, revision, createdAt, updatedAt } }` with `ETag: "<revision>"`.
  - `PUT /admin/settings/:key`: Key validated with `SettingKeySchema` (unknown key -> 400). Body validated with the key's Zod schema, replacing the whole value. Rejects `key` or `revision` in request body (400). If the document exists: requires `If-Match: "<revision>"`, updates atomically, increments `revision`, returns 200 with new `ETag`. If missing: `If-Match` may be omitted or `"0"`, creates document with `revision: 0`, returns 201 with `ETag: "0"`. Race on creation returns 409 CONFLICT via duplicate key error. `If-Match > 0` on missing key returns 404 NOT_FOUND. Dispatches revalidation webhook for affected paths. `site.notifications` is admin-editable but never public.
- **Team**:
  - `GET /admin/team`: Returns list of team members `{ data: AdminTeamMember[] }`, sorted by `order`.
  - `POST /admin/team`: Body: `{ name, roleTitle, bio, credentials?, order?, status? }`. Initials derived server-side from first Unicode code point of first two whitespace-separated words of name, uppercased. Revision starts at 0. Returns 201 with `ETag: "0"`. Dispatches revalidation webhook for `/company`.
  - `PATCH /admin/team/:id`: Requires `If-Match: "<revision>"`. Recomputes initials if name changes. Increments `revision`. Returns 200 with new `ETag`. Dispatches revalidation webhook for `/company`.
  - `DELETE /admin/team/:id`: Requires `If-Match: "<revision>"`. Dispatches revalidation webhook for `/company`.
- **FAQs**:
  - `GET /admin/faqs?scope=`: Returns list of FAQs `{ data: AdminFaq[] }`, optionally filtered by scope, sorted by `order`.
  - `POST /admin/faqs`: Body: `{ question, answer, scope, order?, status? }`. Scope validated against `FaqScopes` enum. Revision starts at 0. Returns 201 with `ETag: "0"`. Dispatches revalidation webhook for affected scope.
  - `PATCH /admin/faqs/:id`: Requires `If-Match: "<revision>"`. Increments `revision`. Returns 200 with new `ETag`. Dispatches revalidation webhook for new and previous scope if changed.
  - `DELETE /admin/faqs/:id`: Requires `If-Match: "<revision>"`. Dispatches revalidation webhook for affected scope.

### Users
GET /admin/users · POST /admin/users/invite (body {currentPassword, email, name, role}; verified through Argon2 queue) · PATCH /admin/users/:id (isActive only; deactivation immediately revokes all active sessions of target user) · POST /admin/users/:id/reset-mfa (body {currentPassword}; verified through Argon2 queue; revokes all sessions of target user as a security fallback and sets mfa.enabled = false)
- An admin cannot deactivate themselves. The last active admin cannot be deactivated.
- Invite email contains a one-time link to admin.[DOMAIN]/accept-invite?token=... valid 24h, single use. Upon accepting invite, a one-time MFA enrollment token is issued.

### Audit
GET /admin/audit-logs?entityType=&actor=&from=&to=&page=&limit= (read-only)
- Page and limit capped at 50 (default 20).
- Returns `{ data: AdminAuditLogItem[], meta: { page, limit, total } }`. Each item contains `{ id, action, entityType, entityId, actor, changes, at }`. Never returns `ipHash` or `userAgent`.
- Every mutating admin action awaits an audit log entry.
- Audit change formatting: reports field names only for long text fields (`summary`, `overview`, `audience`, `deliverables`, `processSteps`, `standards`, `faqs`, `seo`); records `{ field, from, to }` values only for scalar fields (`title`, `slug`, `category`, `group`, `iconKey`, `order`, `status`).

### Dashboard
GET /admin/dashboard -> `{ data: { newLeads: number, leadsLast30Days: number, servicesByStatus: { published: number, draft: number }, recentAudit: Array<{ action: string, entityType: string, at: string }> } }`
- `recentAudit` items strictly contain `{ action, entityType, at }` only (top 5 most recent).

## Revalidation webhook (API -> web, server-to-server)
POST {REVALIDATE_URL} with JSON `{ paths: string[] }` and headers:
- `X-Signature`: HMAC-SHA256(`REVALIDATE_SECRET`, `${timestamp}.${body}`) in hex.
- `X-Timestamp`: Unix timestamp in seconds (integer string).
Web verifies the signature in constant time, rejects stale timestamps (older than 5 minutes), and only revalidates an allowlist of path patterns (`/`, `/services`, `/services/<slug>`, `/company`, `/contact`). Paths come only from allowlist builders:
- `buildServiceRevalidationPaths(slug)`: `['/', '/services', '/services/<slug>']`
- `buildGroupRevalidationPaths()`: `['/', '/services']`
- `buildSettingRevalidationPaths(key)`: `'home.*' -> ['/']`, `'company.story' -> ['/company']`, `'site.contact' -> ['/', '/contact']`, `'site.social' -> ['/', '/contact', '/company']`, `'site.notifications' -> []`
- `buildTeamRevalidationPaths()`: `['/company']`
- `buildFaqRevalidationPaths(scope, previousScope?)`: `'home' -> ['/']`, `'company' -> ['/company']`, `'contact' -> ['/contact']` (union of both scopes if scope changed)
The webhook client never throws; revalidation is dispatched asynchronously after database writes succeed and never delays or alters API responses.
