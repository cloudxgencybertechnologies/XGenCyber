# STACK VERSIONS

Generated in Milestone M0 by reading actual installed system and package versions (no guessed versions).

> **Node.js Environment Note**: Project engines and `.nvmrc` are pinned to Node major `24` (latest patch `24.21.0`). Node 24 is codenamed "Krypton" (Active LTS, supported through 2028-04-30 per the [Node.js Release Schedule](https://github.com/nodejs/release#release-schedule)). The local developer workstation runs `v22.14.0` in compatibility mode.
> **pnpm Version**: `12.6.0` (recorded directly from `pnpm --version`).

| Package / Tool | Version | Date Checked | Source | Notes |
|---|---|---|---|---|
| node | 24 (engines: 24, patch: 24.21.0) | 2026-10-05 | official schedule / dist index | Codename Krypton (Active LTS, support through 2028-04-30 per [Node.js Release Schedule](https://github.com/nodejs/release#release-schedule)) |
| pnpm | 12.6.0 | 2026-10-05 | host system (`pnpm --version`) | Package manager |
| typescript | 6.0.3 | 2026-10-05 | npm registry / lockfile | Highest version officially supported by typescript-eslint 8.71.0 (peerDeps: `>=4.8.4 <6.1.0`) |
| next | 16.4.5 | 2026-11-18 | lockfile | Next.js App Router (M12-14 security update) |
| react | 19.3.0 | 2026-10-05 | lockfile | React core library |
| vite | 8.3.2 | 2026-10-05 | lockfile | Admin SPA bundler & dev server |
| tailwindcss | 4.3.3 | 2026-10-05 | lockfile | Tailwind CSS v4 (@theme tokens in CSS) |
| express | 5.2.1 | 2026-10-05 | lockfile | API server framework |
| body-parser | 2.4.0 | 2026-11-18 | workspace override | Transitive under Express (M12-14 security update) |
| mongoose | 9.11.4 | 2026-11-18 | lockfile | MongoDB ODM (M12-14 security update) |
| zod | 4.6.7 | 2026-10-31 | lockfile | Shared schema validation |
| argon2 | 0.45.1 | 2026-10-05 | npm registry | Password hashing (scheduled for M3) |
| otplib (TOTP library) | 13.5.0 | 2026-10-05 | npm registry | RFC 6238 TOTP library (scheduled for M4) |
| helmet | 8.3.0 | 2026-10-05 | npm registry | HTTP security headers (scheduled for M2) |
| express-rate-limit | 8.7.0 | 2026-10-05 | npm registry | API rate limiting (scheduled for M2) |
| connect-mongo (session store) | 6.0.0 | 2026-10-05 | npm registry | MongoDB session store (scheduled for M4) |
| express-session | 1.19.0 | 2026-10-05 | npm registry | Express session middleware (scheduled for M4) |
| pino | 10.4.0 | 2026-10-05 | npm registry | Fast structured logger (scheduled for M2) |
| vitest | 5.0.3 | 2026-10-05 | lockfile | Unit & integration test runner |
| supertest | 7.3.1 | 2026-10-05 | lockfile | HTTP endpoint test assertions |
| playwright | 1.63.0 | 2026-10-05 | npm registry | E2E browser testing (scheduled for M9) |
| lucide-react | 1.51.0 | 2026-10-05 | lockfile | UI icon suite |
| resend (email SDK) | 6.32.0 | 2026-10-05 | npm registry | Transactional email provider SDK (scheduled for M5) |
