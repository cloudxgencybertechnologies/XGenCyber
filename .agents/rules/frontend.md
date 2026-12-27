# Frontend rules (apps/web and apps/admin)

- Follow docs/DESIGN_SYSTEM.md exactly. Use design tokens (CSS variables / Tailwind theme). Never hardcode colors, fonts, or spacing values outside the tokens.
- Components are built once in the app's ui folder and reused. No copy-pasted variants.
- TypeScript strict. No any without a justifying comment. Types come from packages/shared where possible.
- Public site: server components by default; fetch published content on the server from API_INTERNAL_URL; use metadata API for per-page SEO; mark mockups "Illustrative sample".
- Forms: label every input, show field-level and form-level errors, announce messages with aria-live, disable the button while submitting, never trust client validation alone.
- Accessibility is a requirement: keyboard support, focus states, semantic HTML, AA contrast, reduced motion.
- Self-hosted fonts and icons only. No external CSS/JS. No dangerouslySetInnerHTML.
- Do not add a link to the admin app anywhere on the public site.
- Do not copy code from docs/design/ Stitch files; use them as visual reference.
- Next.js APIs and conventions: Refer to installed types or documentation in apps/web/node_modules/next/dist/docs/ to verify conventions and heed deprecation notices rather than assuming past version APIs.
