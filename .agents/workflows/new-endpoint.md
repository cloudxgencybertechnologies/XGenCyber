---
description: Add a new API endpoint following the project spec and security rules
---
1. Read docs/API_SPEC.md, docs/DATA_MODEL.md, docs/SECURITY.md and the rules in .agents/rules.
2. Confirm the endpoint exists in docs/API_SPEC.md. If it does not, STOP: propose the spec addition (method, path, auth, input, output, errors, rate limit) and wait for approval.
3. Write the Zod request/response schemas in packages/shared.
4. Implement route, controller, service. Apply the middleware chain required by the spec (auth, MFA, role, CSRF, rate limit).
5. Write Supertest tests: success, validation failure, unauthenticated, forbidden, abuse cases (mass assignment, NoSQL operators, oversized body).
6. Add audit-log writes if the action is listed in docs/DATA_MODEL.md.
7. Run typecheck, lint, test. Fix failures.
8. Report: files changed, SEC items verified, tests added, anything not done, open questions.
