# START HERE — how to use this pack

## 1. Set up the project folder
1. Create an empty folder for the project and copy everything from this pack into it (keep the hidden .agents folder).
2. Open THAT folder in Antigravity (File > Open Folder). Do not open a parent folder.
3. In the agent panel, open Customization and confirm the rules (security, backend, frontend, database, content-honesty) and workflows (new-endpoint, new-page, security-review) are listed. Folder names differ between Antigravity versions (.agents vs .agent); if nothing shows, check the current docs or rename the folder.
4. Set the rules to always-on if the UI asks for an activation mode.
5. Add your Stitch screenshots to docs/design/.
6. Initialize git before the agent writes anything, and commit after each milestone.

## 2. Replace placeholders
Search the pack for [COMPANY_NAME], [DOMAIN], [RETENTION_MONTHS], and other [BRACKETS]. Fill in what you know. Leave the rest; the agent is instructed to ask or keep placeholders.

## 3. First prompt (milestone M0)
Paste this into the agent chat:

---
Read AGENTS.md, then docs/PRD.md, docs/ARCHITECTURE.md, docs/SECURITY.md, and docs/TASKS.md. Do not write code yet.
1. Summarize in 10 lines what we are building, the two roles, and the non-goals, so I can confirm you understood.
2. List anything in the docs that is unclear, missing, or conflicting.
3. Produce an implementation plan for milestone M0 only. Include exact package names you intend to install, and say how you will verify their current versions rather than assuming them.
Wait for my approval before implementing.
---

## 4. For every later milestone
Use this prompt, changing the milestone number:

---
Work on milestone M<N> from docs/TASKS.md. Read the docs it references. First give me an implementation plan and list any questions or assumptions. Wait for approval. After implementing, run typecheck, lint, and tests, then report: files changed, SEC items verified (with evidence), tests added, what was not done, and any [placeholders] that need my input.
---

## 5. After each milestone
- Run the /security-review workflow (ideally with a different model than the one that wrote the code).
- Read the diff yourself for anything touching auth, sessions, forms, or database queries.
- Commit. Then start the next milestone in a fresh conversation, so context stays clean and the agent re-reads the docs.

## 6. When the agent gets something wrong
- Do not just correct the code. Ask: "Which document should have prevented this?" and update that document or rule, so the mistake does not return.
- If it invents a fact, endpoint, or library API, tell it to cite the source (doc section or official docs link) or say it is unsure.

## 7. Keep docs and code in sync
If you change a decision (a field, an endpoint, a design token), change the doc FIRST, then the code. Docs are the source of truth.
