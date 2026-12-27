# PROJECT_CONTEXT.md

> **Notice for Incoming AI Models & Reviewers**:
> This document is the comprehensive, verified project context for this repository as of Milestone **M8d-2** (branch `m8d2`).
> All details, file paths, versions, schemas, and configurations herein were verified by directly inspecting workspace code, configurations, git history, and test suites. Do not guess or invent APIs, credentials, or features.

---

## 1. PROJECT OVERVIEW

### 1.1 Purpose & Value Proposition
This application is a dual-tier production platform for **[COMPANY_NAME]** (brand placeholder), a firm providing enterprise **Cybersecurity Services** and **AI Solutions**. The company's positioning statement is:
> *"We build AI, and we keep it secure."*

The website and admin panel are designed to:
1. Present cybersecurity assessments, attack simulations, incident response, and AI agent/automation services clearly with zero exaggerated marketing claims.
2. Build trust with visitors through technical precision, transparent methodology, and strict data privacy.
3. Convert visitors into qualified prospective clients via a secure, abuse-resistant inquiry/quote form.
4. Provide internal administrators with an invite-only, MFA-enforced back-office panel to manage services, groups, leads, website settings, team members, and audit logs.

### 1.2 Target Audiences & Roles
The system defines two active user roles and one reserved role:
- **Visitor (Public)**:
  - No user accounts, no visitor registration, no passwords, no cookies.
  - Can browse public marketing pages (Home, Services Overview, Dynamic Service Details, Company, Resources placeholder, Privacy, Terms).
  - Can submit inquiry/quote forms (`POST /api/v1/public/leads`) protected by Cloudflare Turnstile CAPTCHA, hidden honeypot fields, IP rate limits, and duplicate-submission windows.
- **Administrator (Admin)**:
  - Invite-only accounts with mandatory Multi-Factor Authentication (MFA / TOTP) and 10 single-use Crockford Base32 backup recovery codes.
  - Initial administrator created via CLI (`pnpm admin:create`). Additional admins invited via one-time cryptographically hashed links.
  - Full control over service definitions, service taxonomy groups, lead triage and notes, CSV export, team members, FAQs, site settings, active admin sessions, and immutable audit logs.
  - Lives on dedicated subdomain (`admin.[DOMAIN]`) with `noindex` headers and zero links from the public site.
- **Editor (Reserved)**:
  - Role enum value (`'editor'`) exists in data models for future multi-role support; **not implemented in v1** (treated as non-goal).

### 1.3 Strict Non-Goals for Version 1
Per `docs/PRD.md §8`, the following features are explicitly forbidden from being built:
- No visitor login, social login, comments, or public user accounts.
- No file uploads of any kind (removes significant vulnerability surface).
- No online payments, checkouts, or pricing calculators (services use scope-based custom quotes).
- No blog or resources CMS articles (a static placeholder page exists for `/resources`).
- No multi-language internationalization (i18n).
- No live chat widgets or third-party chatbots.
- No AI client code or AI inference running on the website itself.

---

## 2. TECH STACK

### 2.1 Monorepo & Workspaces
- **Monorepo Manager**: `pnpm` workspaces (v12.6.0 recorded in `package.json` and `.npmrc`).
- **Workspace Packages**:
  - `apps/web`: Public website (Next.js App Router).
  - `apps/admin`: Administrative Single Page Application (React + Vite).
  - `apps/api`: Central REST API (Express + Node.js + Mongoose).
  - `packages/shared`: Shared TypeScript types, Zod schemas, constants, and error codes.
- **Language**: TypeScript 6.0.3 across all apps and packages (`tsconfig.base.json` with strict type checking enabled: `strict: true`, `noImplicitAny: true`, `strictNullChecks: true`).
- **Node.js Target**: Node.js 24 (`engines: { "node": "24", "pnpm": "12" }`, pinned to `24.21.0` in `.nvmrc`; local developer machine runs `v22.14.0` in compatibility mode).

### 2.2 Package Versions & Dependencies

| Layer | Package / Tool | Version | Purpose |
|---|---|---|---|
| **Root Tooling** | `typescript` | 6.0.3 | Monorepo type checking |
| | `eslint` | 10.12.0 | Monorepo flat-config linter (`eslint.config.mjs`) |
| | `prettier` | 3.9.9 | Code formatting |
| | `vitest` | 5.0.3 | Unit and integration test runner |
| | `tsx` | 4.23.15 | TypeScript execution for CLI scripts & smoke tests |
| **Shared** (`packages/shared`) | `zod` | 4.6.5 | Universal schema validation & type inference |
| **API** (`apps/api`) | `express` | 5.2.1 | HTTP web framework |
| | `mongoose` | 9.10.4 | MongoDB Object Document Mapper (ODM) |
| | `argon2` | 0.45.1 | RFC 9106 Argon2id password hashing |
| | `otplib` | 13.5.0 | RFC 6238 TOTP engine for MFA |
| | `helmet` | 8.3.0 | HTTP security headers |
| | `cors` | 2.8.6 | Strict origin allowlisting |
| | `cookie-parser` | 1.4.7 | Session cookie parsing |
| | `express-rate-limit` | 8.7.0 | Memory/distributed request rate limiting |
| | `pino` / `pino-http` | 10.4.0 / 11.0.0 | High-performance JSON structured logging with redaction |
| | `supertest` | 7.3.1 | HTTP endpoint integration testing |
| **Web** (`apps/web`) | `next` | 16.3.8 | React App Router framework (Turbopack) |
| | `react` / `react-dom` | 19.3.0 | React 19 UI library |
| | `tailwindcss` | 4.3.3 | Tailwind CSS v4 (`@theme` tokens in `globals.css`) |
| | `@tailwindcss/postcss`| 4.3.3 | PostCSS integration for Tailwind v4 |
| | `lucide-react` | 1.51.0 | SVG icon suite |
| | `@testing-library/react`| 16.3.3 | React component testing |
| | `jsdom` | 30.1.2 | DOM environment for Vitest |
| **Admin** (`apps/admin`) | `vite` | 8.3.2 | Fast SPA development server & bundler |
| | `react` / `react-dom` | 19.3.0 | React 19 UI library |
| | `react-router-dom` | 7.18.4 | Client-side routing |
| | `tailwindcss` | 4.3.3 | Tailwind CSS v4 (`@tailwindcss/vite` 4.3.3) |
| | `@fontsource/inter` | 5.3.0 | Self-hosted Inter font |
| | `@fontsource/jetbrains-mono` | 5.3.0 | Self-hosted JetBrains Mono font |
| | `qrcode.react` | 4.2.0 | Pure browser SVG QR-code generator for TOTP setup |
| | `lucide-react` | 1.51.0 | SVG icon suite |

### 2.3 Database & External Integrations
- **Primary Database**: MongoDB (configured via `docker-compose.dev.yml` using `mongo:8.0` image on port 27017).
- **Session Storage**: Custom MongoDB session store (`Session` collection) with `SHA-256` token hashing, idle (30m) & absolute (8h) timeouts, and session limits.
- **CAPTCHA / Bot Protection**: Cloudflare Turnstile explicit rendering (`https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit`) verified server-side on `POST /api/v1/public/leads`.
- **Transactional Email**: Resend SDK adapter (`apps/api/src/services/mailer.ts`), supporting `log` transport in development and `resend` in production.
- **Cache Revalidation**: Server-to-server webhook (`POST /api/revalidate`) using HMAC-SHA256 signature verification over request body and Unix timestamp.

### 2.4 Required Environment Variables (Names Only)

#### Database (`.env.example` in root)
- `MONGO_INITDB_ROOT_USERNAME`
- `MONGO_INITDB_ROOT_PASSWORD`
- `MONGO_INITDB_DATABASE`

#### Backend API (`apps/api/.env.example`)
- `NODE_ENV` (`development` | `production` | `test`)
- `PORT` (default `4000`)
- `MONGODB_URI`
- `MONGODB_TEST_URI` (optional dedicated test db URI)
- `TRUST_PROXY_HOPS` (integer, default `0`)
- `RATE_LIMIT_STORE` (`memory` | `mongo`)
- `SERVER_KEEP_ALIVE_TIMEOUT` (ms)
- `SERVER_HEADERS_TIMEOUT` (ms)
- `SERVER_REQUEST_TIMEOUT` (ms)
- `UV_THREADPOOL_SIZE` (recommended `16`)
- `SESSION_SECRET` (min 32 characters)
- `SESSION_COOKIE_NAME`
- `MFA_ENCRYPTION_KEY` (32-byte base64 AES-256-GCM key)
- `RECOVERY_CODE_HMAC_KEY` (32-byte base64 HMAC key)
- `THROTTLE_SALT` (min 32 characters)
- `IP_HASH_SALT` (min 32 characters)
- `WEB_ORIGIN` (exact URL, e.g. `http://localhost:3000`)
- `ADMIN_ORIGIN` (exact URL, e.g. `http://localhost:5173`)
- `TURNSTILE_SECRET_KEY`
- `TURNSTILE_TIMEOUT_MS`
- `EMAIL_TRANSPORT` (`log` | `resend`)
- `EMAIL_PROVIDER_API_KEY`
- `EMAIL_TIMEOUT_MS`
- `EMAIL_FROM`
- `LEAD_NOTIFY_TO`
- `PRIVACY_POLICY_VERSION`
- `REVALIDATE_URL`
- `REVALIDATE_SECRET` (min 32 characters)

#### Public Web App (`apps/web/.env.example`)
- `NEXT_PUBLIC_SITE_URL` (e.g. `http://localhost:3000`)
- `NEXT_PUBLIC_API_URL` (public browser endpoint, e.g. `http://localhost:4000`)
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY`
- `API_INTERNAL_URL` (server-side SSR fetch endpoint, e.g. `http://localhost:4000`)
- `REVALIDATE_SECRET` (shared secret matching API)
- `SECURITY_CONTACT_EMAIL` (RFC 9116 security contact)
- `PRIVACY_POLICY_VERSION` (version string displayed on `/privacy`)
- `RELEASE_BUILD` (set to `1` during production builds to disallow mock values)

#### Admin SPA (`apps/admin/.env.example`)
- `VITE_API_URL` (optional: defaults to relative `/api/v1` via Vite dev proxy)
- `VITE_PUBLIC_SITE_URL` (optional: enables "View on public site" link in service editor)

---

## 3. FOLDER STRUCTURE

```
/
├── .agents/                               # Custom agent rules and workflows
│   ├── rules/
│   │   ├── backend.md                     # Backend API & service layer rules
│   │   ├── content-honesty.md             # Strict prohibition on fabricated facts/numbers
│   │   ├── database.md                    # Mongoose sanitization and indexing rules
│   │   ├── frontend.md                    # Accessible UI, tokens, and contrast rules
│   │   └── security.md                    # Security mandates (SEC-xxx requirements)
│   └── workflows/
│       ├── new-endpoint.md                # Protocol for implementing new API routes
│       ├── new-page.md                    # Protocol for implementing web or admin pages
│       └── security-review.md             # Review checklist against docs/SECURITY.md
├── docs/                                  # Project specifications (Source of Truth)
│   ├── ADMIN_DEV_SETUP.md                 # Local admin setup & MFA walkthrough
│   ├── API_SPEC.md                        # Complete specification for all /api/v1 endpoints
│   ├── ARCHITECTURE.md                    # Architectural overview, sessions, caching, CI
│   ├── CONTENT.md                         # Real marketing copy, 18 seed services, placeholders
│   ├── DATA_MODEL.md                      # Schema definitions, fields, indexes, revisions
│   ├── DESIGN_SYSTEM.md                   # Visual tokens, colors, typography, components
│   ├── PRD.md                             # Scope, user roles, positioning, non-goals
│   ├── SECURITY.md                        # Mandatory security requirements (SEC-001 to SEC-084)
│   ├── SEC_TRACEABILITY.md                # Traceability matrix mapping SEC items to code & tests
│   ├── STACK_VERSIONS.md                  # Pinned dependency versions and rationale
│   ├── TASKS.md                           # Milestone task tracking (M0 through M10)
│   └── design/
│       ├── README.md                      # Visual design guidelines
│       └── home.stitch.html               # Stitch visual reference HTML (do not copy raw)
├── apps/
│   ├── api/                               # Express REST API application
│   │   ├── src/
│   │   │   ├── config/                    # Zod-validated environment config (`env.ts`)
│   │   │   ├── data/                      # Initial seed services and groups data
│   │   │   ├── lib/                       # Utility helpers (Argon2 queue, crypto, csv, logger, mappers)
│   │   │   ├── middleware/                # Express middleware (auth, csrf, cors, rateLimit, error)
│   │   │   ├── models/                    # Mongoose database models (User, Service, Lead, etc.)
│   │   │   ├── routes/
│   │   │   │   ├── admin/                 # Protected admin route handlers
│   │   │   │   │   ├── auditLogs.ts       # GET /admin/audit-logs
│   │   │   │   │   ├── auth.ts            # Admin auth, MFA, recovery, session management
│   │   │   │   │   ├── dashboard.ts       # GET /admin/dashboard
│   │   │   │   │   ├── faqs.ts            # CRUD /admin/faqs
│   │   │   │   │   ├── groups.ts          # CRUD /admin/groups
│   │   │   │   │   ├── leads.ts           # Triage, notes, delete, CSV export /admin/leads
│   │   │   │   │   ├── services.ts        # CRUD, reorder, publish/unpublish /admin/services
│   │   │   │   │   ├── settings.ts        # GET, PUT /admin/settings
│   │   │   │   │   ├── team.ts            # CRUD /admin/team
│   │   │   │   │   └── users.ts           # Invite, deactivate, reset-mfa /admin/users
│   │   │   │   └── public/                # Public unauthenticated routes
│   │   │   │       ├── leads.ts           # POST /public/leads (Turnstile, rate limit, honeypot)
│   │   │   │       └── read.ts            # GET /public/services, groups, settings, team, faqs
│   │   │   ├── scripts/                   # CLI maintenance scripts (createAdmin, seed, unlock)
│   │   │   ├── services/                  # Business logic services (audit, mailer, session, throttle)
│   │   │   ├── tests/                     # 60 Vitest integration test suites (Supertest + Mongo)
│   │   │   ├── app.ts                     # Express application factory
│   │   │   └── server.ts                  # Server entrypoint with graceful shutdown & timeouts
│   │   └── package.json
│   ├── web/                               # Public website (Next.js App Router)
│   │   ├── scripts/
│   │   │   └── build.mjs                  # Build hardening script with RELEASE_BUILD verification
│   │   ├── src/
│   │   │   ├── app/                       # Next.js App Router pages
│   │   │   │   ├── .well-known/           # RFC 9116 security.txt route
│   │   │   │   ├── api/revalidate/        # HMAC-SHA256 cache revalidation endpoint
│   │   │   │   ├── company/               # /company page (story, team, principles)
│   │   │   │   ├── contact/               # /contact page (consultation form)
│   │   │   │   ├── privacy/               # /privacy policy page
│   │   │   │   ├── resources/             # /resources placeholder page
│   │   │   │   ├── services/              # /services overview and /services/[slug] detail
│   │   │   │   ├── terms/                 # /terms page
│   │   │   │   ├── layout.tsx             # Root layout with navbar, footer, metadata
│   │   │   │   ├── page.tsx               # Homepage
│   │   │   │   ├── not-found.tsx          # 404 page
│   │   │   │   ├── error.tsx              # Error boundary
│   │   │   │   ├── robots.ts              # Dynamic robots.txt
│   │   │   │   └── sitemap.ts             # Dynamic sitemap.xml
│   │   │   ├── components/                # Accessible React UI components
│   │   │   │   ├── form/                  # LeadForm, TurnstileWidget, TextField, Select, etc.
│   │   │   │   ├── home/                  # Hero, TrustStrip, ServicesShowcase, FaqAccordion, etc.
│   │   │   │   ├── layout/                # Navbar, DesktopNav, MobileMenu, Footer
│   │   │   │   └── ui/                    # Button, Badge, Card, Container, Section
│   │   │   ├── config/                    # Web environment configuration (`env.ts`)
│   │   │   ├── lib/                       # API client, fallbacks, route helpers
│   │   │   ├── proxy.ts                   # Next.js request interception (per-request CSP nonces)
│   │   │   └── tests/                     # 18 Vitest component, route, and contrast test suites
│   │   └── package.json
│   └── admin/                             # Admin Single Page Application (React + Vite)
│       ├── src/
│       │   ├── api/                       # Typed API client (`client.ts`) with lazy CSRF & ETag
│       │   ├── auth/                      # AuthContext, RequireAuth, RequireStage state machine
│       │   ├── components/
│       │   │   ├── common/                # Modal, ConfirmDialog, RepeatableList, Button, TextField
│       │   │   └── layout/                # AppShell (sidebar navigation, responsive toggle)
│       │   ├── hooks/                     # Custom hooks (`useApiQuery` with race condition guard)
│       │   ├── pages/                     # Routed admin pages
│       │   │   ├── service-form/          # 9 modular service form sections & `useServiceForm`
│       │   │   ├── AcceptInvitePage.tsx   # /accept-invite screen (URL token strip)
│       │   │   ├── AuditLogsPage.tsx      # /audit-logs viewer with filters and pagination
│       │   │   ├── ComingSoonPage.tsx     # Placeholder for unbuilt admin sections
│       │   │   ├── DashboardPage.tsx      # /dashboard metrics & recent activity
│       │   │   ├── EnrollPage.tsx         # /enroll MFA initiate screen
│       │   │   ├── EnrollSetupPage.tsx    # /enroll/setup QR-code & TOTP verification
│       │   │   ├── GroupsPage.tsx         # /groups management with inline CRUD & concurrency
│       │   │   ├── LoginPage.tsx          # /login screen
│       │   │   ├── ProfilePage.tsx        # /profile screen (password change, session revocation)
│       │   │   ├── RecoveryCodesPage.tsx  # /enroll/recovery (10 backup codes display & copy)
│       │   │   ├── ServiceFormPage.tsx    # /services/new & /services/:id editor
│       │   │   └── ServicesPage.tsx       # /services list table, search, filters, actions
│       │   ├── tests/                     # 22 Vitest UI, client contract, and accessibility test suites
│       │   ├── App.tsx                    # React Router configuration & route guards
│       │   └── index.css                  # Tailwind v4 theme tokens & Fontsource imports
│       └── package.json
├── packages/
│   └── shared/                            # Shared data contract package
│       ├── src/
│       │   ├── schemas/                   # Zod schemas for all models & request/response DTOs
│       │   │   ├── api.ts                 # Base API response envelopes & ErrorCodes enum
│       │   │   ├── audit.ts               # Audit log query and item schemas
│       │   │   ├── auth.ts                # Auth request bodies, session DTOs, invite schemas
│       │   │   ├── content.ts             # Team member and FAQ schemas
│       │   │   ├── dashboard.ts           # Dashboard metrics response schema
│       │   │   ├── leads.ts               # Public submission & admin triage lead schemas
│       │   │   ├── services.ts            # Service, group, and reorder schemas
│       │   │   └── settings.ts            # Known settings keys and schemas
│       │   ├── constants.ts               # Roles, Categories, IconKeys, BudgetRanges
│       │   ├── primitives.ts              # Sanitized text primitives, ObjectId validator
│       │   └── index.ts                   # Main shared exports
│       └── package.json
├── scripts/
│   └── smokeTest.ts                       # End-to-end built server HTTP smoke test suite
├── docker-compose.dev.yml                 # Local MongoDB service container
├── eslint.config.mjs                      # Monorepo ESLint flat configuration
├── package.json                           # Root scripts and dev dependencies
├── pnpm-workspace.yaml                    # Workspace definition
└── tsconfig.base.json                     # Root TypeScript compiler options
```

---

## 4. ARCHITECTURE & DATA FLOW

### 4.1 System Topology
```
                  ┌──────────────────────────────────────────────┐
                  │                 VISITOR                      │
                  └──────────────┬──────────────────┬────────────┘
                                 │                  │
                1. GET HTML (SSR)│                  │ 3. POST /public/leads
                                 ▼                  │    (Direct from browser)
                    ┌────────────────────────┐      │
                    │       apps/web         │      │
                    │   Next.js App Router   │      │
                    │   (www.[DOMAIN])       │      │
                    └───────────┬────────────┘      │
                                │                   │
             2. Server-side SSR │                   │
             read fetch (cached)│                   │
                                ▼                   ▼
                    ┌────────────────────────────────────────┐
                    │               apps/api                 │
                    │         Express 5 + Mongoose           │
                    │            (api.[DOMAIN])              │
                    └───────┬────────────────────────┬───────┘
                            │                        │
         5. State mutations │                        │ 6. HMAC-SHA256 Webhook
            trigger updates │                        │    POST /api/revalidate
                            ▼                        ▼
                    ┌───────────────┐        ┌───────────────┐
                    │    MongoDB    │        │  apps/web     │
                    │  Collections  │        │  Data Cache   │
                    └───────────────┘        └───────────────┘
                            ▲
                            │
                            │ 4. REST API (Cookie + CSRF)
                            │
                    ┌───────┴────────────────┐
                    │       apps/admin       │
                    │    React + Vite SPA    │
                    │    (admin.[DOMAIN])    │
                    └────────────────────────┘
                            ▲
                            │
                  ┌─────────┴────────────────────┐
                  │        ADMINISTRATOR         │
                  └──────────────────────────────┘
```

### 4.2 Data Flow Sequences

#### 1. Public Content Delivery & Caching (SSR + ISR)
1. Visitor requests `https://www.[DOMAIN]/services`.
2. `apps/web/src/proxy.ts` intercepts the request: generates a cryptographically secure 16-byte base64 nonce, constructs a strict Content Security Policy (`script-src 'self' 'nonce-...'`), attaches `x-nonce` to request headers, and strips it from response headers.
3. Next.js Server Components fetch published data from `apps/api` via `API_INTERNAL_URL/api/v1/public/services`.
4. Next.js caches API responses using persistent Data Cache (`next: { revalidate: 3600, tags: ['services'] }`), protecting the backend API from visitor traffic spikes.
5. If the backend API is unreachable, `apps/web` gracefully falls back to static content constants from `docs/CONTENT.md` without exposing stack traces.

#### 2. Lead Submission & Abuse Prevention
1. Visitor completes the consultation form on `/contact` or `/services/[slug]`.
2. Cloudflare Turnstile executes and returns a single-use verification token (valid for 300 seconds).
3. Browser posts directly to `https://api.[DOMAIN]/api/v1/public/leads` with payload `{ name, email, company, phone, interestCategory, serviceSlug, message, consent, turnstileToken, website }`.
4. **API Security Validation Pipeline**:
   - **Origin Check**: Verifies `Origin === WEB_ORIGIN` (rejects mismatch with `403 FORBIDDEN`).
   - **Body Validation**: Zod `.strict()` schema enforcement (`PublicLeadSubmissionSchema`).
   - **Persistent IP Rate Limit**: MongoDB `RateLimitCounter` (5/hour, 20/day per IP identity: IPv4 exact, IPv6 `/48`). Exceeding returns `429 RATE_LIMITED` with `Retry-After`.
   - **Honeypot Check**: Inspects `website` field. If filled, returns silent `201 { data: { received: true } }` without saving or sending alerts.
   - **Turnstile Verification**: Server verifies token against Cloudflare Siteverify API (no `remoteip` sent for privacy). Fails closed with `400 CAPTCHA_FAILED` or `503 SERVICE_UNAVAILABLE`.
   - **Duplicate Detection**: 10-minute duplicate window keyed on `HMAC-SHA256(THROTTLE_SALT, 'lead|dup|<email>|<message>')`. Duplicate returns silent 201.
   - **Persistence**: Lead saved to MongoDB with HMAC-SHA256 hashed IP (`source.ipHash`), policy version, and TTL expiration index (`expiresAt`).
   - **Notification**: Asynchronously triggers email alert to `LEAD_NOTIFY_TO` (non-blocking).
   - **Response**: HTTP 201 `{ data: { received: true } }` (never echoes stored data).

#### 3. Administrative Session & Authentication Architecture
1. **Initial Bootstrap**: First admin created via CLI (`pnpm admin:create`). CLI hashes password with Argon2id and generates a 1-hour one-time MFA enrollment token.
2. **MFA Enrollment**: Admin visits `/enroll?token=...`. Token is immediately stripped from browser URL bar (`history.replaceState`). Admin enters email, password, and token (`POST /admin/auth/mfa/enroll/initiate`), establishing a temporary `pending_enrollment` session (10m lifetime). Admin scans SVG QR-code (`POST /admin/auth/mfa/enroll/start`), enters 6-digit TOTP code (`POST /admin/auth/mfa/enroll/confirm`), receives 10 Crockford Base32 recovery codes, and session is promoted to `authenticated`.
3. **Subsequent Login**:
   - Admin submits credentials to `POST /admin/auth/login`.
   - `LoginThrottle` checked BEFORE password verification.
   - Password verified through serialized `Argon2Queue` (max 4 concurrent, IP rate limited).
   - Unknown and existing accounts receive identical timing and generic 401 error to prevent user enumeration.
   - On valid credentials, an opaque 256-bit random cookie (`sid`) is set with `stage: 'pending_mfa'` (5m lifetime).
   - Admin enters TOTP code or backup recovery code at `POST /admin/auth/mfa/verify`. Replay protection prevents reuse of the same TOTP time step. Recovery code usage triggers an instant email alert to all admins.
   - Cookie session is regenerated and promoted to `authenticated` (30m idle, 8h absolute timeout).
4. **CSRF Protection**:
   - `Origin` header must match `ADMIN_ORIGIN` on all mutating routes.
   - Session-bound `X-CSRF-Token` derived on-demand as `HMAC-SHA256(sessionIdHash + ":" + userId, SESSION_SECRET)`.
5. **Optimistic Concurrency Control**:
   - Every mutating route on `Service`, `ServiceGroup`, `Setting`, `TeamMember`, `Faq`, and `Lead` status updates requires `If-Match: "<revision>"`.
   - On mismatch, returns `409 CONFLICT` ("Document has been modified") prompting admin to reload without overwriting concurrent edits.

#### 4. Cache Invalidation via Revalidation Webhook
1. When an admin creates, updates, publishes, unpublishes, or reorders services or settings, the API dispatches an asynchronous server-to-server webhook:
   `POST {REVALIDATE_URL}` with JSON `{ paths: ['/', '/services', '/services/<slug>'] }`.
2. Webhook includes security headers:
   - `X-Timestamp`: Unix timestamp in seconds.
   - `X-Signature`: `HMAC-SHA256(REVALIDATE_SECRET, `${timestamp}.${body}`)`.
3. Next.js route (`apps/web/src/app/api/revalidate/route.ts`) verifies the HMAC in constant time, verifies timestamp freshness (skew <= 300s past, <= 60s future), checks paths against an allowlist, and triggers Next.js `revalidatePath()`.

---

## 5. IMPLEMENTED FEATURES

### 5.1 Status by Milestone

| Milestone | Description | Code Status | Notes |
|---|---|---|---|
| **M0** | Monorepo scaffolding, TypeScript strict, tooling, Docker dev db | **Complete** | Pinned versions in `STACK_VERSIONS.md`, lint & typecheck clean. |
| **M1** | Shared package schemas, enums, error codes, types | **Complete** | Strict Zod schemas, rejects unknown fields. |
| **M2** | API foundation: Express app, Helmet, CORS, rate limits, Pino logger, health | **Complete** | Strict security headers, body size limit 100kb. |
| **M3** | Mongoose models, indexes, dev seed (18 services, 9 groups), admin CLI | **Complete** | Idempotent seed, password hashing, zero passwords logged. |
| **M4 / M4.1** | Authentication, MFA enrollment, TOTP verify, recovery codes, sessions, lockout | **Complete** | Full Supertest coverage, lockout schedule, replay protection. |
| **M5** | Public API: published reads, `POST /public/leads` with Turnstile & abuse controls | **Complete** | Draft leakage prevented, Turnstile mocked in tests, email adapter. |
| **M6a** | Admin API: Services, Groups, Users CRUD, Argon2 queue, login throttle fix | **Complete** | Optimistic concurrency (`If-Match`), category immutability. |
| **M6b** | Admin API: Settings, Team, FAQs, Leads inbox, CSV export, Dashboard, Audit logs | **Complete** | Backpressure CSV streaming, formula injection defense (SEC-035). |
| **M7a** | Public Website: Foundation, layout, home page, SEO, strict CSP, revalidation | **Complete** | Self-hosted fonts, Organization JSON-LD, security.txt, robots.txt. |
| **M7b** | Public Website: Sub-pages (/services, /services/[slug], /company, /contact, /privacy, /terms), LeadForm | **Complete** | Full state machine, accessible form primitives, smoke verified. |
| **M8a** | Admin App Foundation: Vite SPA, Tailwind v4 tokens, AuthContext, API client, router | **Complete** | Relative proxy client, ETag/If-Match handling, lazy CSRF. |
| **M8c** | Admin App Shell, Dashboard & Audit Viewer: AppShell layout, useApiQuery hook, metrics, audit table | **Complete** | Real schema fields, accessible table, pagination, rate limit notices. |
| **M8d-1** | Admin App: Services list, filters, publish/unpublish/delete dialogs, reorder, Groups CRUD | **Complete** | Debounced search, atomic reorder, conflict resolution banners. |
| **M8d-2** | Admin App: Service Forms (/services/new & /services/:id), 9 sections, dirty tracking | **Complete** | Auto-suggest slug, repeatable lists, 409 conflict handling. |
| **M8e** | Admin App: Content & Settings UI (Settings, Team, FAQs management) | **Partial** | Backend API complete; Admin frontend routes show `ComingSoonPage`. |
| **M8f** | Admin App: Leads Inbox UI (Table, detail drawer, status triage, notes, CSV export) | **Partial** | Backend API complete; Admin frontend route shows `ComingSoonPage`. |
| **M8g** | Admin App: Users & Account Security UI (Admin directory, invite modal, reset MFA) | **Partial** | Backend API complete; ProfilePage works, `/users` route shows `ComingSoonPage`. |
| **M8h** | Admin App: Hardening & Smoke (accessibility walkthrough, SPA headers verification) | **Not Started**| Scheduled after M8e-g complete. |
| **M9** | End-to-end Hardening: Playwright E2E tests, Lighthouse 90+, OWASP ZAP scan | **Not Started**| Scheduled after M8 completes. |
| **M10** | Production Deployment Readiness: Dockerfiles, CI pipeline, runbooks, backup tests | **Not Started**| Final milestone. |

### 5.2 Codebase Search for Stubs / Incomplete Code
A full regex search for `TODO`, `FIXME`, `STUB`, `HACK`, `XXX` across the repository shows:
- Zero unfinished business logic `TODO`s or `FIXME`s in production source files.
- References in `apps/api/src/config/env.ts` and `apps/web/scripts/build.mjs` represent forbidden keyword checks (`'todo'`, `'dummy'`) to reject weak environment secrets.
- Unbuilt admin pages are cleanly encapsulated as `<ComingSoonPage title="..." />` in `apps/admin/src/App.tsx`.

---

## 6. CODE CONVENTIONS

### 6.1 Naming Patterns & File Organization
- **File Extensions**: `.ts` for pure TypeScript logic, `.tsx` for React components. Configuration files use `.ts` or `.mjs`.
- **Imports**: All internal relative TypeScript module imports explicitly include the `.js` extension (e.g. `import { auth } from './auth.js';`), conforming to modern ECMAScript module resolution (`NodeNext`).
- **Shared Package Exports**: Referenced in `apps/*` via `@site/shared`. In development and test runs, TypeScript and bundlers resolve `@site/shared` directly to TypeScript source (`./src/index.ts`) via the `"source"` export condition. Production builds resolve to `./dist/index.js`.
- **Modular Sections**: Complex pages (e.g. `ServiceFormPage`) decompose sections into dedicated subdirectories (`pages/service-form/`) with co-located custom hooks (`useServiceForm.ts`).

### 6.2 Data Validation & Error Handling
- **Input Validation**: Every request boundary validates `req.params`, `req.query`, and `req.body` using Zod schemas with `.strict()` to reject mass-assignment and unexpected fields.
- **Controller-Service-Model Separation**: Route handlers (controllers) parse input, call domain services, and return mapped DTOs. Only domain services touch Mongoose models directly.
- **Error Response Envelope**:
  ```json
  {
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Human readable message",
      "details": [
        { "field": "email", "message": "Invalid email address" }
      ]
    }
  }
  ```
- **Error Codes Enum**: Centrally defined in `packages/shared/src/schemas/api.ts` (`VALIDATION_ERROR`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `INTERNAL`, etc.).
- **Client Error Handling**: Client API fetcher (`apps/admin/src/api/client.ts`) converts non-2xx responses into typed `ApiError` instances carrying `code`, `status`, and `retryAfterSeconds`.

### 6.3 Security Conventions
- **NoSQL Injection Prevention**: No raw `req.body` or `req.query` objects are ever passed directly into Mongoose filters. Text searches strictly use `$expr` with `$indexOfCP` and `$toLower`, avoiding dynamic regex construction from user input.
- **Content Honesty**: No fabricated statistics, testimonials, or certifications. Long text fields not provided by the owner are preserved as `[BRACKET PLACEHOLDERS]`.
- **Plain-Text Content**: All content fields strictly reject HTML tags (`<\/?[a-zA-Z][^>]*>` or unclosed `<script`). Never use `dangerouslySetInnerHTML` with user- or admin-authored content.
- **CSV Injection Prevention**: All exported CSV cells are sanitized through `escapeCsvCell()`: cells starting with `=`, `+`, `-`, `@`, or leading tabs/control characters are prefixed with a single quote (`'`), numbers are cast to safe strings, and double quotes are escaped per RFC 4180.
- **Redaction**: Pino logger redacts `password`, `cookie`, `authorization`, `token`, `secret`, `mfa` fields, and request bodies for auth and lead endpoints.

---

## 7. EXISTING DOCS & REPORTS

| File Path | Summary | Most Recent Phase Covered |
|---|---|---|
| `AGENTS.md` | Primary operating manual and rules of engagement for AI agents. Mandatory 11-point working agreement, golden rules, source-of-truth reading hierarchy, and stack definition. | Governing document (all phases) |
| `START_HERE.md` | Quickstart guide for setting up the project workspace, configuring agent rules, replacing company placeholders, and structuring milestone prompts. | Setup guide |
| `docs/PRD.md` | Product Requirements Document defining business goals, two active roles (Visitor, Admin), page inventories for web and admin apps, and strict v1 non-goals. | Foundation |
| `docs/ARCHITECTURE.md` | System topology, data flow diagrams, environment variables, CSP policies, session lifetimes, caching strategy, emergency lockout runbook, and architectural decision log. | System architecture |
| `docs/DATA_MODEL.md` | Database source of truth specifying Mongoose schemas, field types, constraints, unique indexes, TTL policies, and optimistic concurrency rules (`revision`). | Data layer |
| `docs/API_SPEC.md` | Complete REST API specification for base path `/api/v1`. Documents input schemas, status codes, query parameters, revalidation webhooks, and rate limits. | API layer |
| `docs/SECURITY.md` | Definitive catalog of security requirements with unique identifiers (`SEC-001` through `SEC-084`). Covers auth, input handling, CSP, CORS, and known operational limitations (§J). | Security foundation |
| `docs/SEC_TRACEABILITY.md` | Traceability matrix tracking implementation status of every `SEC-xxx` requirement across codebase files, functions, and automated test suites. | Milestone M4 completion |
| `docs/DESIGN_SYSTEM.md` | Visual design system specification: color tokens (`--cream`, `--navy`, `--blue`), typography scales, spacing grids, Lucide icon keys, and component contracts. | Design system |
| `docs/CONTENT.md` | Source of truth for real marketing copy, tone guidelines, and 18 seed services (11 Security, 7 AI Solutions) with strict content honesty rules. | Content layer |
| `docs/STACK_VERSIONS.md` | Pinned package versions recorded from host environment and lockfile during M0, including LTS support schedules and compatibility notes. | Tooling |
| `docs/TASKS.md` | Central roadmap and task tracking document breaking the project into sequential milestones M0 through M10. Documents acceptance criteria and progress. | **Milestone M8d-2** (current branch `m8d2`) |
| `docs/ADMIN_DEV_SETUP.md` | Walkthrough guide for spinning up the local admin environment, running `pnpm admin:create`, scanning TOTP QR-codes, and recovering locked accounts. | Admin setup |
| `docs/design/README.md` | Instructions for maintaining visual fidelity against reference mockups without copying external CDN scripts or dummy brand assets. | Visual design |
| `.agents/rules/backend.md` | Rules governing Express architecture, Zod validation, Mongoose sanitization, and service layer separation. | Agent rule |
| `.agents/rules/frontend.md` | Rules governing accessible HTML, WCAG AA contrast, Tailwind CSS v4 `@theme` tokens, and React component state. | Agent rule |
| `.agents/rules/database.md` | Rules governing MongoDB indexing, TTL expiration, unique compound keys, and NoSQL injection defenses. | Agent rule |
| `.agents/rules/security.md` | Security constraints enforcing OWASP ASVS Level 2 compliance and mandatory `SECURITY.md` traceability. | Agent rule |
| `.agents/rules/content-honesty.md` | Prohibits fabricating numbers, statistics, certifications, prices, or client logos; mandates bracket placeholders. | Agent rule |
| `.agents/workflows/new-endpoint.md` | Step-by-step workflow guide for adding a new API endpoint from schema definition to route testing. | Agent workflow |
| `.agents/workflows/new-page.md` | Step-by-step workflow guide for building a new public page or admin screen. | Agent workflow |
| `.agents/workflows/security-review.md` | Audit checklist for verifying pull requests and milestones against `docs/SECURITY.md`. | Agent workflow |

> **Most Recent Phase Report**:
> The most recent milestone actively under development is **Milestone M8d-2 / M8d2.1** on branch `m8d2`. Recent git commits (`6733e05` through `8cd8802`) cover the complete implementation of Admin Service Forms (Basics, Overview, Audience, Deliverables, Process Steps, Standards, FAQs, Related Services, SEO), Repeatable Lists, dirty tracking, slug generation, category immutability on edit, and optimistic concurrency.

---

## 8. KNOWN ISSUES, LIMITATIONS & RISKS

Per `docs/SECURITY.md §J` and architectural analysis, the following operational nuances and technical debts exist:

1. **Standalone MongoDB Lack of Multi-Document Transactions**:
   - The development environment runs standalone MongoDB without replica set transactions.
   - Audit log write failures do not roll back mutations (mutations succeed, audit error is logged).
   - Check-then-delete race condition on service group deletion: a service could theoretically reference a group concurrently between the reference count check and the delete command.
2. **Rate Limiting & Throttling Nuances**:
   - Fixed-window lead rate limiting (`5/hour`, `20/day` per IP) allows boundary bursts of up to 2x across window boundaries.
   - Lead rate limiter runs before CAPTCHA verification; failed CAPTCHA attempts consume visitor IP rate limit quotas.
   - Duplicate-key race on initial window creation in Mongo IP limiter fails open gracefully.
   - Account lockout alert ceiling (10 failures/hr) is a sliding window; distributed attackers can bypass email+subnet throttling without global lockout (mitigated by mandatory MFA).
   - An attacker with a known valid password can trigger consecutive bad MFA attempts to keep an admin's account MFA-locked (DoS vector; mitigated by emergency CLI unlock `pnpm admin:unlock`).
3. **Third-Party & Network Dependencies**:
   - Cloudflare Turnstile tokens are single-use and expire in 5 minutes (300 seconds). Network failure or timeout to Cloudflare fails closed (`503 SERVICE_UNAVAILABLE`).
   - Lead notification emails are dispatched once without an asynchronous retry queue.
   - HMAC revalidation webhooks rely on server clock synchronization (skew tolerance <= 300s past, <= 60s future).
4. **Static Single Page Application (SPA) Security Headers**:
   - `apps/admin` is a compiled static Vite SPA. Client-side code cannot set HTTP response headers (`Content-Security-Policy`, `Cache-Control: no-store`, `X-Robots-Tag: noindex`).
   - In Milestone M10, the production static web server (Nginx, Caddy, Cloudflare Pages) must be explicitly configured to send these headers.
5. **Honeypot Autofill Risk**:
   - Aggressive browser password managers or form autofill tools could populate the hidden honeypot input (`q_hx7` / `website`), resulting in a silent 201 drop. (Mitigated by random DOM id, `aria-hidden="true"`, `tabIndex={-1}`, and `autoComplete="off"`).
6. **Pending Brand Data & Legal Review**:
   - Brand assets, company legal entity name, domain name, contact phone, and privacy policy copy currently use `[BRACKET PLACEHOLDERS]` pending client legal review.

---

## 9. HOW TO RUN

### 9.1 Prerequisites
- **Node.js**: Major version 24 (or 22.14.0+ in compatibility mode).
- **pnpm**: Version 12.6.0+ (`corepack enable pnpm`).
- **Docker**: Docker & Docker Compose (for local MongoDB).

### 9.2 Initial Setup & Environment Configuration
1. Clone the repository and install all dependencies:
   ```bash
   pnpm install
   ```
2. Configure local environment files from templates:
   ```bash
   cp .env.example .env
   cp apps/api/.env.example apps/api/.env
   cp apps/web/.env.example apps/web/.env
   cp apps/admin/.env.example apps/admin/.env
   ```
3. Start the local MongoDB container:
   ```bash
   docker compose -f docker-compose.dev.yml up -d
   ```
4. Seed the database with development services (18 services, 9 groups):
   ```bash
   pnpm db:seed
   ```
5. Create the initial administrator (interactive TTY prompt):
   ```bash
   pnpm admin:create
   ```
   *Follow the on-screen prompt to enter email, name, and password. Copy the printed one-time MFA enrollment token.*

### 9.3 Development Servers
Start all applications concurrently:
```bash
pnpm dev
```
Or run individual applications:
- **API Server** (`http://localhost:4000`):
  ```bash
  pnpm --filter api dev
  ```
- **Public Web App** (`http://localhost:3000`):
  ```bash
  pnpm --filter web dev
  ```
- **Admin Panel SPA** (`http://localhost:5173`):
  ```bash
  pnpm --filter admin dev
  ```

### 9.4 Build Commands
- **Build all packages**:
  ```bash
  pnpm build
  ```
- **Production Release Build for Web** (strictly enforces real environment variables):
  ```bash
  RELEASE_BUILD=1 pnpm --filter web build
  ```

### 9.5 Quality Checks & Test Commands
- **Typecheck across monorepo**:
  ```bash
  pnpm typecheck
  ```
- **Lint across monorepo**:
  ```bash
  pnpm lint
  ```
- **Run all automated test suites** (103 test files, 881 passing tests):
  ```bash
  pnpm test
  ```
- **Run package-specific tests**:
  ```bash
  pnpm --filter @site/shared test    # 3 files, 42 tests
  pnpm --filter api test             # 60 files, 455 tests
  pnpm --filter web test             # 18 files, 181 tests
  pnpm --filter admin test           # 22 files, 203 tests
  ```
- **Run end-to-end built server smoke tests**:
  ```bash
  pnpm test:smoke
  ```

### 9.6 Administrator Maintenance CLI Utilities
- **Reissue expired MFA enrollment token**:
  ```bash
  pnpm admin:reissue-enrollment
  ```
- **Emergency unlock for locked administrator account**:
  ```bash
  pnpm admin:unlock
  ```

---

## 10. SUGGESTED NEXT STEPS

Based on `docs/TASKS.md` and current code completion, work on Milestone **M8 (Admin App)** is nearing completion. The logical sequence of upcoming work is:

### 1. Milestone M8e: Content & Settings UI
- Implement frontend interfaces inside `apps/admin/src/pages/` for:
  - Settings editors (`/settings` or `/content`): 7 known settings (`site.contact`, `site.social`, `home.hero`, `home.trustItems`, `home.engagement`, `company.story`, `site.notifications`) with corrupt setting recovery support.
  - Team members manager (`/team`): Table, add/edit modal with optimistic concurrency (`If-Match`), credentials array editor.
  - FAQs manager (`/faqs`): Scope-filtered list (`home`, `company`, `contact`), add/edit dialog with optimistic concurrency.
- Replace `<ComingSoonPage title="Content" />`, `Team`, and `FAQ` routes in `apps/admin/src/App.tsx`.

### 2. Milestone M8f: Leads Inbox UI
- Implement frontend interface for `/leads`:
  - Filterable leads table (status, interest category, date range, search query).
  - Lead detail drawer / modal displaying submission details, snapshot service title, and audit timeline.
  - Status transition dropdown (`new` -> `contacted` -> `qualified` -> `closed` / `spam`) sending `If-Match: "<revision>"`.
  - Notes append form (`POST /admin/leads/:id/notes`) without bumping revision.
  - Streamed CSV export button triggering `GET /admin/leads/export.csv`.

### 3. Milestone M8g: Users & Account Security UI
- Implement frontend interface for `/users`:
  - Admin user directory showing active/inactive admins and enrollment status.
  - Invite Admin modal (`POST /admin/users/invite`) requiring admin's current password.
  - Deactivate user action with last-admin guard (SEC-022).
  - Reset user MFA action (`POST /admin/users/:id/reset-mfa`).

### 4. Milestone M8h: Admin Hardening & Smoke
- Keyboard navigation walkthrough and accessibility audit across all admin views.
- Production SPA build and smoke test verifying zero client-side bundle secrets.

### 5. Milestone M9: End-to-End Hardening & Security Verification
- Playwright end-to-end tests covering visitor inquiry submission to admin lead triage and service publishing.
- Lighthouse performance and accessibility audits on public pages (target 90+).
- OWASP ZAP baseline scan against staging deployment.
- Verification and sign-off of all items in `docs/SECURITY.md §I`.

### 6. Milestone M10: Production Deployment Readiness
- Production Dockerfiles for `api` and `web`, and static hosting setup for `admin`.
- Cloudflare Access / IP allowlist configuration in front of `admin.[DOMAIN]`.
- Replacement of all `[BRACKET PLACEHOLDERS]` with confirmed legal and commercial data.
- Benchmark Argon2id parameters directly on production hardware under CPU caps.
