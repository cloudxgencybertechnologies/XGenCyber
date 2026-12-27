# AGENTS.md — [COMPANY_NAME] website

Read this file first. Then read the docs listed under "Source of truth" before planning any work.

## What this project is
A marketing website plus admin panel for [COMPANY_NAME], a company offering cybersecurity services and AI solutions.
- Visitors: no accounts. They read pages and submit a contact/quote form.
- Admin: invite-only accounts with MFA. Admins manage services, content, leads, and other admins.

## Source of truth (read in this order)
1. docs/PRD.md — scope, roles, non-goals
2. docs/ARCHITECTURE.md — apps, folders, data flow, env vars
3. docs/DATA_MODEL.md — every collection and field
4. docs/API_SPEC.md — every endpoint
5. docs/SECURITY.md — requirements with IDs (SEC-xxx)
6. docs/DESIGN_SYSTEM.md — tokens, fonts, components
7. docs/CONTENT.md — real content and content rules
8. docs/TASKS.md — milestones; work on ONE milestone at a time

If two documents conflict, stop and ask. Do not pick one silently.

## Stack
Monorepo (pnpm workspaces), TypeScript strict everywhere.
- apps/web: Next.js (App Router) + Tailwind — public site
- apps/admin: React + Vite + Tailwind — admin panel
- apps/api: Node.js + Express + Mongoose + Zod — API
- packages/shared: Zod schemas and shared types
- Database: MongoDB. Tests: Vitest (+ Supertest for the API, Playwright for end-to-end).
Exact versions are recorded in docs/STACK_VERSIONS.md. Never guess a version or an API.

## Golden rules
1. Never invent facts. No made-up prices, statistics, certifications, clients, testimonials, or SLAs. Use [BRACKET] placeholders. See .agents/rules/content-honesty.md.
2. Never invent library APIs. If unsure how a library works, read its installed types or official docs, or say you are unsure.
3. If the docs do not answer a question, ask. Do not fill the gap with assumptions.
4. Security requirements in docs/SECURITY.md are mandatory. A feature is not done until its SEC items pass.
5. Do only what the current milestone asks. No extra features, no refactors outside scope.
6. Every endpoint and form: validate input with Zod (.strict()), whitelist fields, never pass req.body into a query.
7. No secrets in code, logs, or client bundles. Use environment variables validated at startup.
8. Plan first, wait for approval, then implement. Finish with tests and a short summary of what changed and what was not done.
9. Every external claim (CVE IDs, version support dates, library behavior) must include a source link or be labeled "unverified".

## Commands (create these in M0; keep them working)
- pnpm install
- pnpm dev (all apps) / pnpm --filter <app> dev
- pnpm typecheck, pnpm lint, pnpm test
- pnpm test:smoke (starts built server and verifies core error responses carry shared ErrorCodes)
- pnpm admin:create (CLI to create the first admin)
- pnpm db:seed (development seed only)

## Definition of done (every milestone)
Typecheck, lint, and tests pass. Acceptance criteria in docs/TASKS.md are met. Relevant SEC items verified. No TODOs left without a note in the summary.
## Working agreement (mandatory)
1. Work on ONE task at a time, exactly as written. Do not add, skip, or reorder items.
2. PHASE 1 is read-only: inspect, run commands, report findings. Make NO edits until the owner replies "APPROVED". 
3. Never retype code in reports. When asked to show code, print it with a command (for example Get-Content with line numbers) and paste the raw output. Never summarize or abbreviate it.
4. Write the failing test FIRST. Run it. Show that it fails for the right reason. Then fix. Never edit an existing test, doc, or requirement to make a failure go away; if you believe one is wrong, stop and ask.
5. Edit only the files listed in the task. If another file must change, stop and ask.
6. Never use a library API from memory. Read the installed .d.ts or official docs for the installed version, and cite the file path.
7. No new dependencies unless the task says so.
8. Maximum 3 fix attempts per failing test. After the third, stop, revert your last change, and report the failing output and your best hypothesis.
9. Every claim in a report must be backed by pasted command output. Anything not verified is labeled UNVERIFIED.
10. When done: run typecheck, lint, tests, and the BUILT server smoke checks; paste raw output; commit on the task branch; do not push; stop.
11. Reports contain only facts shown by command output. Error codes, message strings, file names, and numbers in a report must be copied from output or code you printed in the same report. If you cannot show it, write UNVERIFIED. Before finishing, grep the codebase for every error code and identifier you mention in the report and fix any that do not exist.