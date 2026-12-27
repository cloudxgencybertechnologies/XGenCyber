---
description: Security review of the current changes against docs/SECURITY.md
---
1. Read docs/SECURITY.md fully.
2. List every file changed in this milestone or branch.
3. For each SEC item relevant to the changes, mark: PASS (with evidence: file/line or test name), FAIL, or NOT APPLICABLE.
4. Actively look for: missing auth/MFA/CSRF middleware on routes, unvalidated input, req.body passed into queries, mass assignment, fields leaking in responses, secrets in code or logs, permissive CORS, missing rate limits, HTML injection, unsafe CSV export, verbose errors, weak cookie flags, new dependencies without justification.
5. Try to write one failing test for each suspected issue.
6. Output a table: SEC ID | status | evidence | fix needed. Then a prioritized fix list (critical, high, medium, low).
7. Do NOT fix anything in this workflow unless asked; review only.
