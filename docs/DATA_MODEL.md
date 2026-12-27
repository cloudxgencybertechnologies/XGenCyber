# DATA MODEL (MongoDB / Mongoose)

General rules
- All collections: timestamps (createdAt, updatedAt). _id is ObjectId.
- Every schema has a matching Zod schema in packages/shared. Models and Zod must agree.
- Enable mongoose.set('sanitizeFilter', true) (verify in the installed Mongoose docs) AND validate all input with Zod before it reaches a query.
- Use strict schemas. Unknown fields are rejected, never stored.
- Never return passwordHash, mfa secrets, recovery hashes, or IP data in any response.
- Indexes listed below are required.

## User
| Field | Type | Notes |
|---|---|---|
| email | string | required, unique, lowercased, trimmed, max 254 |
| passwordHash | string | argon2id, required |
| name | string | 1-80 |
| role | enum 'admin' \| 'editor' | default 'admin'. v1 only uses 'admin' |
| isActive | boolean | default true |
| mfa.enabled | boolean | default false |
| mfa.secretEnc | string | TOTP secret encrypted with AES-256-GCM (MFA_ENCRYPTION_KEY, AAD = userId) |
| mfa.lastAcceptedTimeStep | number | default 0; RFC 6238 time step number used for replay protection. Replay check uses $or: [{ 'mfa.lastAcceptedTimeStep': 0 }, { 'mfa.lastAcceptedTimeStep': { $lt: step } }]. Set at enrollment confirmation to prevent replaying enrollment code. |
| mfa.recoveryCodeHashes | string[] | HMAC-SHA256 hashes of one-time recovery codes (16 Crockford Base32 characters formatted XXXX-XXXX-XXXX-XXXX, normalized before hashing, hashed with dedicated RECOVERY_CODE_HMAC_KEY), max 10 |
| mfa.failedAttempts | number | default 0; atomic per-user MFA failure counter across sessions (progressive delay + alert) |
| mfa.lockedUntil | Date \| null | Per-user MFA lockout timestamp across sessions |
| failedPasswordReauthCount | number | default 0; counter of failed currentPassword checks on sensitive actions (invite, reset-mfa, change-password); after 3 failures, current session is destroyed |
| lastLoginAt | Date \| null | |
| passwordChangedAt | Date | |
| enrollment.tokenHash | string \| null | SHA-256 of one-time MFA enrollment token; account cannot use normal login without enrolled MFA; consumed atomically at enroll/confirm |
| enrollment.expiresAt | Date \| null | Expiry for one-time enrollment token (1 hour) |
| enrollment.attempts | number | default 0; counter of initiate attempts (max 5 before token invalidation) |
| invite.tokenHash | string \| null | SHA-256 of one-time invite token |
| invite.expiresAt | Date \| null | 24h |
Indexes: unique(email), sparse(enrollment.tokenHash), sparse(invite.tokenHash).
Note: Runtime login throttling and IP/email lockout state are maintained in the separate `LoginThrottle` collection to treat existing and non-existing accounts identically and prevent user enumeration.

## ServiceGroup
| Field | Type | Notes |
|---|---|---|
| name | string | 2-60 (e.g. "Assess", "Respond", "Automation and Agents") |
| slug | string | unique within category, kebab-case |
| category | enum 'security' \| 'ai' | |
| order | number | |
| revision | number | integer, default 0, incremented atomically on every mutation |
Indexes: unique(category, slug).

## Service
| Field | Type | Notes |
|---|---|---|
| title | string | 3-90 |
| slug | string | unique, kebab-case, immutable after first publish unless admin confirms (redirect needed) |
| category | enum 'security' \| 'ai' | |
| group | ObjectId -> ServiceGroup | must belong to same category |
| summary | string | 20-160, plain text, used on cards and meta description fallback |
| overview | string[] | 1-4 plain-text paragraphs, each max 800 |
| audience | {title: string(max 60), text: string(max 240)}[] | 0-4 ("Who needs it") |
| deliverables | string[] | 0-12, each max 160 ("What you get") |
| processSteps | {title: string(max 60), text: string(max 300)}[] | 0-8 |
| standards | string[] | 0-10 tags (e.g. "OWASP Top 10") each max 40 |
| faqs | {question: string(max 160), answer: string(max 800)}[] | 0-8 |
| iconKey | enum | from the fixed list in packages/shared (see DESIGN_SYSTEM.md) |
| relatedServices | ObjectId[] -> Service | max 3 |
| order | number | display order inside group |
| status | enum 'draft' \| 'published' | default 'draft', immutable via create/update bodies |
| seo.title | string | max 60, optional |
| seo.description | string | max 160, optional |
| publishedAt | Date \| null | |
| createdBy / updatedBy | ObjectId -> User | |
| revision | number | integer, default 0, incremented atomically on every mutation |
Indexes: unique(slug), (category, group, order), (status).
Validation: text fields are plain text. Reject strings containing HTML tags. Never render with dangerouslySetInnerHTML.

Concurrency and Timestamps (Decision D2):
- Concurrency approach: integer `revision` field incremented atomically on every mutation (`$inc: { revision: 1 }`). Mutating routes for `Setting`, `TeamMember`, `Faq`, `Service`, `ServiceGroup`, and `Lead` status changes and lead `DELETE` enforce optimistic concurrency control via `If-Match` header containing the expected revision to prevent lost updates.
- Lead notes append (`POST /admin/leads/:id/notes`) is append-only and does NOT require `If-Match` and does NOT bump `revision` (to prevent notes from conflicting with concurrent status triage). Notes array is capped at maximum 100 notes per lead.
- Setting first creation / upsert: `PUT /admin/settings/:key` requires `If-Match` if the document already exists; if missing, `If-Match` may be omitted or `"0"`, creating the document with `revision: 0`. Race on creation returns 409 CONFLICT on duplicate key error.
- Timestamp approach: `updatedAt` is maintained by Mongoose timestamps on `$set` updates across all mutations (PATCH, publish, unpublish, and reorder).

## Lead
| Field | Type | Notes |
|---|---|---|
| name | string | 2-100 |
| email | string | valid email, max 254 |
| company | string | max 120, optional |
| phone | string | max 30, optional, loose pattern |
| interestCategory | enum 'security' \| 'ai' \| 'both' \| 'unsure' | |
| service | ObjectId -> Service \| null | optional |
| serviceTitleSnapshot | string | copy of title at submission time |
| message | string | 10-2000 |
| consent.accepted | boolean | must be true |
| consent.at | Date | |
| consent.policyVersion | string | comes from env var PRIVACY_POLICY_VERSION (D2) |
| status | enum 'new' \| 'contacted' \| 'qualified' \| 'closed' \| 'spam' | default 'new' |
| notes | {authorId, text(max 1000), at}[] | internal only, max 100 notes per lead |
| source.page | string | derived ONLY from serviceSlug: "/services/<slug>" or "/contact". Never from Referer header (D1) |
| source.ipHash | string | HMAC-SHA256(ip, IP_HASH_SALT). Never store raw IP |
| source.userAgent | string | sanitized, control characters stripped, truncated to 200 |
| expiresAt | Date | createdAt + [RETENTION_MONTHS], TTL index |
| revision | number | integer, default 0, incremented atomically on status mutation |
Indexes: (status, createdAt desc), (email), (createdAt desc), TTL on expiresAt.

## RateLimitCounter (MongoDB Distributed Fixed-Window & Duplicate Store)
| Field | Type | Notes |
|---|---|---|
| key | string | unique HMAC string (IP window counter or duplicate hash) |
| count | number | incremented counter ($inc) |
| expiresAt | Date | TTL expiration date, indexed with expireAfterSeconds: 0 |
| createdAt | Date | timestamp |
| updatedAt | Date | timestamp |
Index: unique(key), TTL on expiresAt (expireAfterSeconds: 0).

## TeamMember
name (2-80), roleTitle (max 80), bio (max 400), credentials string[] (max 6, each max 60; ONLY real, admin-entered), initials (derived server-side from first Unicode code point of first two whitespace-separated words of name, uppercased), order, status draft|published, revision (integer, default 0, incremented on update).

## Faq
question (max 160), answer (max 800), scope enum 'home' | 'company' | 'contact', order, status draft|published, revision (integer, default 0, incremented on update).

## Setting (key-value, validated per key by Zod)
key (unique), value (object), revision (integer, default 0, incremented on update). Known keys and their Zod schemas live in packages/shared:
- site.contact: {email, phone?, address?, hours?, responseTime?}
- site.social: {linkedin?, github?, x?}
- site.notifications: {leadRecipients: email[] (max 5)} (admin-only, never public)
- home.hero: {label, headlineParts, subtext, primaryCta, secondaryCta, note}
- home.trustItems: string[4]
- home.engagement: {cards: {name, description, bullets[], ctaLabel}[]}
- company.story: {paragraphs[], facts: {label, value}[]}
Unknown keys are rejected.

## AuditLog (append-only)
actor (ObjectId -> User | null), action (string, e.g. 'service.update'), entityType, entityId, changes ({field, from, to}[] with secrets omitted, long text truncated), ipHash, userAgent (truncated), at.
No update or delete endpoints. Indexes: (at desc), (entityType, entityId), (entityType, at desc), (actor, at desc).
Logged actions: login success/failure, logout, MFA enroll/reset, password change, invite created/accepted, user (de)activated, every create/update/delete/publish on services, groups, content, team, FAQ, settings, lead status change, lead delete, CSV export.
Lead audit entries: lead email is NEVER logged or audited in plaintext; recorded as HMAC-SHA256(THROTTLE_SALT, 'lead-email|' + normalizedEmail). Notes append records { field: 'note.added' } without note text.

## Session (Custom Mongoose Session Store)
| Field | Type | Notes |
|---|---|---|
| _id | ObjectId | Internal Mongo document id |
| sessionIdHash | string | SHA-256 hash of the 256-bit random cookie session token. Unique index. Plaintext cookie value must be exactly 43 base64url characters, validated before hashing. |
| publicId | string | Separate random public token (UUIDv4/nanoid) for session enumeration and revocation |
| userId | ObjectId -> User | Reference to authenticated user |
| stage | enum 'pending_mfa' \| 'pending_enrollment' \| 'authenticated' | Current session progression stage |
| pendingEnrollmentSecretEnc | string \| null | AES-256-GCM encrypted TOTP secret (AAD = userId), never plaintext |
| mfaAttempts | number | default 0; max 5 attempts per pending session, then session is destroyed immediately |
| ipHash | string | Salted HMAC of client IP |
| userAgent | string | Truncated client user-agent string |
| createdAt | Date | Session creation timestamp |
| lastSeenAt | Date | Last request activity timestamp; write-throttled to at most once per minute in MongoDB, but 30-min idle timeout is strictly enforced in memory on every request |
| expiresAt | Date | Expiration timestamp: 5 min for pending_mfa, 10 min for pending_enrollment, 30 min idle / 8 hours absolute for authenticated sessions. Indexed with MongoDB TTL index. |
Indexes: unique(sessionIdHash), unique(publicId), (userId, stage), TTL on expiresAt.
Session Limits & Capping:
- Pending sessions per user are capped at max 3 (creating a 4th deletes the oldest pending session).
- Authenticated sessions per user are capped at max 10 (promoting/creating an 11th deletes the oldest authenticated session).
CSRF Token Derivation:
- The CSRF token is NOT stored in MongoDB. It is derived deterministically on-demand as `HMAC-SHA256(sessionIdHash + ":" + userId, SESSION_SECRET)`.
- Effect of rotating `SESSION_SECRET`: immediately invalidates all issued client-side CSRF tokens without terminating active sessions in MongoDB; clients transparently fetch a fresh CSRF token via `GET /admin/auth/csrf` on their next session touch or 403 CSRF_INVALID response.

## LoginThrottle (MongoDB-backed Distributed Rate Limiting & Lockout)
| Field | Type | Notes |
|---|---|---|
| key | string | HMAC-SHA256 of normalized submitted email (for global ceiling) OR email + IP subnet (for progressive delay) using THROTTLE_SALT |
| attempts | number | Atomic count of consecutive failed attempts incremented via $inc ONLY on authentication failure |
| lockedUntil | Date \| null | Lockout release timestamp. Checked BEFORE password verification. Lock condition matches lockedUntil: null OR lockedUntil: { $lte: now } to allow re-lock after expiry. Delay computed from atomic attempts count. |
| lastAlertSentAt | Date \| null | Timestamp of last dispatched alert email (deduplicated to 1/hour per account) |
| updatedAt | Date | Last attempt timestamp |
| expiresAt | Date | Expiration timestamp for automatic cleanup via MongoDB TTL index |
Indexes: unique(key), TTL on expiresAt.
Concurrency & Consistency:
- Atomic upsert $inc ensures identical database operations and timing whether the submitted email exists or does not exist.
- Concurrent upserts gracefully catch and retry MongoDB duplicate-key errors (E11000).
- Audit policy: audit log entry recorded on first failure per window and on each lockout state transition only.


