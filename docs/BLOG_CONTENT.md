# Blog Content & Authoring Guidelines

This document specifies the authoring standards, supported Markdown subset, image constraints, and honesty rules for all blog posts.

---

## 1. Editorial & Content Honesty Rules
1. **Never Invent Facts**: No unverified metrics, synthetic customer testimonials, fake pricing, or non-existent CVEs.
2. **No Bracket Placeholders**: Published posts must never contain bracket placeholders such as `[COMPANY_NAME]`, `[STAT]`, `[METRIC]`, or `[PRICE]`. The API strictly blocks publishing posts containing bracket placeholders.
3. **Evidence-Based Citations**: Any external claims, research findings, or security advisories must link to verifiable sources or official documentation using HTTPS links.

---

## 2. Supported Markdown Subset
Blog post bodies are processed by a pure TypeScript AST parser (`packages/shared/src/markdown`) and rendered by pure React components without `dangerouslySetInnerHTML`.

The following constructs are supported:
- **Headings**:
  - `## Heading 2` (renders as section title with auto-generated anchor ID)
  - `### Heading 3` (renders as subsection heading with auto-generated anchor ID)
  - `#### Heading 4` (renders as sub-subsection)
  *(Note: `# Heading 1` is normalized to `h2` because the page title provides the single `h1` landmark).*
- **Inlines**:
  - `**bold text**` or `__bold text__`
  - `*italic text*` or `_italic text_`
  - `` `inline code` ``
- **Links**:
  - External links: `[Anchor Text](https://example.com)`. External links automatically receive `target="_blank"`, `rel="noopener noreferrer nofollow"`, and screen-reader accessible `(opens in new tab)` text. Allowed schemes: `https:`, `mailto:`, or site-relative paths starting with `/`.
  - Disallowed schemes (`javascript:`, `data:`, `vbscript:`, etc.) are stripped and converted to safe plain text.
- **Code Blocks**:
  - Fenced code blocks with optional language tag (e.g. ```` ```bash ````).
- **Blockquotes**:
  - Lines beginning with `> ` render styled blockquotes.
- **Lists**:
  - Bulleted lists with `- ` or `* `
  - Numbered lists with `1. `, `2. `, etc.
- **Thematic Breaks**:
  - `---` or `***` on a dedicated line renders a semantic horizontal rule `<hr>`.

### Prohibited / Stripped Elements:
- **Raw HTML**: All raw HTML tags (e.g., `<script>`, `<style>`, `<iframe>`, `<div>`, `<img>`) are stripped or escaped during lexical parsing.
- **Embedded Images**: Markdown images (`![alt](url)`) are forbidden in post bodies; article visuals must use the dedicated Cover Image mechanism.

---

## 3. Post Metadata Constraints
- **Title**: Required, 1 to 120 characters, plain text, no bracket placeholders.
- **Slug**: Required, 1 to 80 characters, kebab-case (`^[a-z0-9]+(?:-[a-z0-9]+)*$`). Auto-generated on creation; locked permanently once published.
- **Excerpt**: Required, 1 to 300 characters, plain text summary.
- **Category**: Single choice from allowed categories:
  - `security-insights`
  - `ai`
  - `company-news`
  - `guides`
- **Tags**: 0 to 5 tags, each lowercase kebab-case and up to 30 characters.
- **Author Name**: 1 to 80 characters, plain text.
- **Body**: 1 to 60,000 characters.

---

## 4. Cover Image Guidelines
- **Upload Formats**: PNG, JPEG, or WebP. SVG and GIF are strictly rejected. Magic bytes are validated on the server.
- **Maximum File Size**: 2 MB.
- **Alt Text**: Mandatory, 1 to 160 characters. Must describe the illustration for accessibility.
- **Display**: Displayed on the blog list card (16:9 ratio) and at the top of the post detail page.

