---
description: Build a new public page or admin screen from the design system
---
1. Read docs/DESIGN_SYSTEM.md, docs/CONTENT.md, docs/PRD.md and .agents/rules/frontend.md.
2. List the components the page needs. Reuse existing ones; create missing ones in the shared ui folder first.
3. Write the page using tokens only. Fetch data on the server (public site) from the documented endpoints only.
4. Add SEO metadata (public pages), labels and aria attributes, keyboard behavior, responsive layout for 390/768/1024/1280/1440.
5. Use [BRACKET] placeholders for unknown facts; label mockups "Illustrative sample".
6. Run typecheck and lint; run Lighthouse and a keyboard-only walkthrough; note results.
7. Report: files changed, components added, placeholders needing owner input, accessibility notes.
