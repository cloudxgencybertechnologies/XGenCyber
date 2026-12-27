# DESIGN SYSTEM

Visual reference: docs/design/ contains the Stitch HTML and screenshots. They are a VISUAL REFERENCE ONLY.
Do NOT copy from the Stitch files: the Tailwind CDN script, Google Fonts links, external icon fonts, inline event handlers, placeholder company name "Vanguard", invented numbers, prices, certifications, or copy. Rebuild components cleanly with the tokens below.

## 1. Look and feel
Calm, warm, precise, premium. A professional consulting feel with a modern product-site polish. Alternating surface and white sections with dark carbon panels for emphasis. Product-style mockups show the services in action.
Forbidden: gradients, neon or glow, glassmorphism, 3D objects, padlock/shield clip art, stock photos of hackers, emojis, mixed icon styles, heavy shadows.

## 2. Color tokens
| Token | Hex | Use |
|---|---|---|
| --surface | #F4F5F7 | Page background |
| --white | #FFFFFF | Cards |
| --ink | #0B0B0F | Text |
| --carbon | #0A0A0C | Dark panels, hero, footer |
| --charcoal | #15151A | Dark cards, elevated dark surfaces |
| --line-dark | #2A2B31 | Borders on dark surfaces |
| --red | #D4141C | Primary buttons, links, active states |
| --red-hover | #B80F18 | Button hover |
| --red-soft | #FBE9EA | Highlight/active tints |
| --silver | #C9CDD4 | Primary text on dark surfaces |
| --steel | #8A919C | Secondary text on dark surfaces |
| --silver-soft | #E8EAEE | Tags, subtle icon containers, neutral tints |
| --slate | #4A5160 | Secondary text on light surfaces |
| --border | #E2E4E9 | 1px borders on light surfaces |
| --danger-bg / --danger-text | #FEE2E2 / #991B1B | CRITICAL badge, error states |
| --warn-bg / --warn-text | #FEF3C7 / #92400E | HIGH badge, warnings |
| --info-bg / --info-text | #E3EAF8 / #1E3A8A | Information alerts |
| --success-bg / --success-text | #DCFCE7 / #166534 | Success states |
Rules: one accent (red). White text on red buttons; verify AA contrast with a checker and adjust shade if needed. Define tokens as CSS variables and map them in Tailwind config. Never hardcode hex values in components. --slate is adjusted to #4A5160 to strictly meet WCAG 2.2 AA (>= 4.5:1) on #F4F5F7 (surface) and #FFFFFF (white). Error text color --danger-text is #991B1B, verified for strict WCAG 2.2 AA contrast on both #FFFFFF white (8.3:1) and #F4F5F7 surface (7.6:1). Error background --danger-bg is #FEE2E2.

## 3. Typography (self-hosted via next/font in web, Fontsource in admin)
- Headlines: bold clean sans (Inter Tight or Inter), tight leading. 1-3 key words per headline in italic serif accent (Instrument Serif Italic).
- Body: Inter, 16-18px, line-height 1.6, max line length about 65ch.
- Labels: JetBrains Mono, uppercase, 11-12px, letter-spacing 0.08em.
Scale (desktop): Display 64, H1 44, H2 32, H3 24, body-lg 18, body 16, small 14, label 12. Use clamp() for responsive sizing.
If a font file cannot be self-hosted, fall back to system-ui and report it. No runtime requests to Google Fonts.

## 4. Spacing, layout, shape
- 8px base grid: 4, 8, 12, 16, 24, 32, 48, 64, 96, 112.
- Container max 1200px (padding 24 mobile / 48 desktop). 12-column grid, 24px gutter.
- Section vertical padding 112 desktop / 64 mobile.
- Radius: 8 buttons and inputs, 14 cards, 4 badges.
- Cards: white, 1px --border, no shadow (at most shadow-sm on the hero dashboard).
- Breakpoints: 640 / 768 / 1024 / 1280.

## 5. Icons
lucide-react, stroke 1.5, one size set (16, 20, 24). Service icons come from this fixed iconKey enum (verify each name exists in the installed lucide version):
globe, smartphone, cloud, network, siren, scan-search, graduation-cap, users, presentation, swords, wrench, workflow, bot, sparkles, mic, layout-template, code, megaphone, shield-check, file-text.

## 6. Motion and accessibility
- Transitions 150-250ms (color, border, opacity, small translate). Honor prefers-reduced-motion.
- Visible focus ring (2px blue, 2px offset) on every interactive element.
- Keyboard accessible nav, dropdowns (Esc closes), tabs (arrow keys), accordions.
- Semantic HTML, one h1 per page, labels on all inputs, aria-live for form messages, skip-to-content link.
- Contrast AA minimum. Do not convey meaning with color alone (badges carry text).

## 7. Components (build once in a shared UI folder per app, then reuse)
Global: Navbar (desktop + mobile menu), Footer, Container, Section, SectionHeader (mono label + heading with serif accent + text), Button (variants: primary, secondary, ghost, link, lime, outlineInverse; sizes), Badge/Tag, Breadcrumbs.
- `Button` variants:
  - `primary`: `#FFFFFF` text on `#D4141C` (`bg-red text-white hover:bg-red-hover`). Contrast 5.36:1.
  - `secondary`: `#0B0B0F` on `#FFFFFF` (`bg-white text-ink border border-border hover:bg-surface`). Contrast 19.64:1.
  - `ghost`: `#0B0B0F` text on transparent (`text-ink hover:bg-silver-soft`).
  - `link`: text link button styling with underline on hover (`text-red`).
  - `outlineInverse`: `#FFFFFF` text on transparent (`bg-transparent text-white border border-white/40 hover:bg-white/10 active:translate-y-px`). Strictly for dark carbon panels. Contrast 19.78:1.
- Layout Primitives (`apps/web/src/components/ui/`):
  - `AngularImageSlot`: Responsive image/media slot with desktop angular clip-path (`polygon(12% 0, 100% 0, 100% 100%, 0 100%)`) and decorative seam triangles (`aria-hidden="true"`). Mobile is squared. Preserves zero CLS via explicit aspect ratio and dimension attributes. Supports fallback to token-based brand SVGs (`/images/art-home.svg`, `/images/art-ai.svg`, `/images/art-service.svg`) when `src` is omitted.
  - `SplitHero`: Two-column container layout (`content` slot + `media` slot) with mobile-first stacking (content first), responsive grid (`grid-cols-1 lg:grid-cols-2`), desktop `reverse` option, and zero hard-coded copy.
  - `ValueCardRow` & `ValueCard`: Semantic responsive grid (`<ul>` or `<ol>`) for feature/process presentation with 1, 2, or 3 columns. Supports step numbers (`stepNumber="01"`), explicit Lucide icons, bottom accent bar (`border-blue`), subtle hover/focus-within tint (`bg-cream/70`), and optional `AppLink` with visible focus ring.
Content: ServiceCard, PillarCard, ServiceGroupList, TabSwitcher (Security | AI Solutions), ProcessSteps (horizontal + vertical), Checklist, FaqAccordion, StatBlock, CtaPanel (navy), SeverityBadge, ProductMockupCard (illustrative sample), TeamCard.
Forms (under `apps/web/src/components/form`):
- `TextField`: Explicit `<label>` linked via `htmlFor`/`id`, required indicator marked in text (`* (required)`), min 44px touch height (`min-h-[44px]`), focus ring `focus-visible:ring-2 focus-visible:ring-[var(--blue)] focus-visible:ring-offset-2`, `aria-describedby` linking to error or hint, `aria-invalid` on validation failure.
- `TextArea`: Multi-line text input with identical accessible label, 44px min tap area, focus ring, and aria error binding.
- `Select`: Dropdown select matching design system styling, min 44px height, focus ring, label and aria error links.
- `Checkbox`: Accessible checkbox with visible label, min 44px touch container, focus ring, and consent link integration.
- `TurnstileWidget`: Cloudflare Turnstile explicit render container with accessible status announcements via polite live region (`aria-live="polite"`).
- `FormMessage`: Banner for global status (success confirmation, 429 rate limit countdown/notice, 503 unavailable, validation error banner) using `role="alert"` or `aria-live="polite"`.
Admin only: AppShell (sidebar + topbar), DataTable (sort, filter, pagination), StatusPill, ConfirmDialog, Toast, EmptyState, ServiceForm (repeatable fields for deliverables/steps/FAQs), ReorderList, AuditLogTable.

## 8. Navbar spec (public)
- Layout: Left: logo + [COMPANY_NAME]. Center: Desktop navigation (at `lg:` >= 1024px). Right: Primary CTA "Get in Touch" linking to `/contact` (`<Button href="/contact" variant="primary" size="sm">Get in Touch</Button>`). Sticky, 1px bottom border.
- Navigation pattern: Accessible WAI-ARIA disclosure pattern across 3 mega menus (`services`, `company`, `resources`): disclosure `<button>` triggers with `aria-expanded` and matching `aria-controls` (`services-mega-menu`, `company-mega-menu`, `resources-mega-menu`), no `aria-haspopup="true"`, no `role="menu"`, no `role="menuitem"`. Only ONE panel open at a time; pointer moving between triggers switches panels immediately without flicker or overlap. Active top-level links receive `aria-current="page"`.
- Desktop Mega Menus (>= 1024px, `hidden lg:flex`):
  - Triggers: Disclosure `<button>` with chevron indicator. Click toggles (with 300ms click shield preventing hover double-toggle); hover opens (mouse `pointerType` only) with 150ms close debounce on exit from trigger and panel (re-entry cancels). Keyboard: ArrowDown opens and focuses the first REAL link (coming-soon items are skipped because they are non-interactive); Escape closes and restores focus to that specific menu's trigger; Tab/Shift+Tab walk links in DOM order; outside pointerdown or blur dismisses active panel; link click (including same-page hash links) or route change dismisses panel.
  - Services Panel (`MegaMenuPanel`): Container width, white background, `border-b border-border`, shadow-xl, `max-height calc(100vh - 4rem)` with `overflow-y-auto`. Left 3 cols: tinted `bg-cream/70` "Featured services" block. Right 9 cols: 3 columns (2 for Cybersecurity Services, 1 for AI Solutions) with Lucide icons (soft-blue circle `#E3EAF8`, blue icon `#2B4FD9`), title, 1-line summary, thin divider. Bottom-right: "View all services" link to `/services`.
  - Standard Mega Menu Panels (`StandardMegaMenuPanel` for Company and Resources): Same positioning/wrapper as Services. Left 3 cols: cream featured block with title, text, and primary CTA (`AppLink` styled with Button classes). Right 9 cols: 2 columns x 3 rows grid of 6 items each.
  - Coming-soon items rule: Items without a published page render as non-link static elements (`data-coming-soon="true"`) with no `href`, no `tabindex`, not focusable, exposing semantic visible text (title, badge, description) naturally to screen readers (no invalid `aria-label` or `aria-disabled` on generic `<div>`), muted text that strictly meets WCAG AA contrast (>= 4.5:1, `#5A6473` on `#FFFFFF` = 5.99:1; zero opacity utilities that reduce contrast), and a small Badge component (`variant="soft-blue"`).
  - Footer link: Optional bottom link row for menus defining one (Company: "About the company →" to `/company`; Resources omits footer link, providing "Resources overview →" via featured CTA).
- Mobile Navigation (< 1024px, `lg:hidden`):
  - Hamburger trigger opens accessible drawer dialog with focus trap, body scroll lock, opaque cream background, and Escape restoration.
  - Generalized `MobileNavAccordion` component powering Services, Company, and Resources collapsible accordions.
  - Interactive touch targets >= 44px min tap area, zero horizontal overflow at 360px. Coming-soon items render as static text with badge, excluded from the focus trap query.
- Security: No link to admin anywhere. No inline style attributes (CSP compliance). Fully keyboard and screen reader accessible.

## 9. Page layouts
Home: hero (label, headline, subtext, two buttons, note) -> illustrative dashboard mockup labeled "Illustrative sample" -> trust strip (4 items) -> services showcase with tabs -> how we work (4 steps with changing mockup) -> two spotlight cards (sample finding, sample voice-agent transcript, both labeled illustrative) -> how we engage (4 cards, no prices) -> FAQ -> navy CTA panel -> footer.
Services overview, Service detail (main column + sticky quote form), Company, Contact, Resources placeholder: follow the structures in the Stitch prompts saved in docs/design/PROMPTS.md if present; otherwise ask.
Admin: dense, calm, same tokens. Sidebar nav: Dashboard, Services, Groups, Leads, Content, Team, FAQ, Users, Audit log, Account.

## 10. Service detail page spec (public)
- **Layout pattern**: Single clean reading column (8/12 grid columns on desktop, full width on mobile) accompanied by a sticky sidebar card (4/12 grid columns on desktop >= 1024px, hidden on tablet and mobile). No sticky in-page sub-navigation.
- **Hero section (`ServiceHero`)**:
  - Breadcrumbs: `Home` (`/`), `Services` (`/services`), Group name rendered as plain text `<span>` (omitting `href` to avoid non-existent routes/404s), and current Service Title (`aria-current="page"`).
  - Category and practice badge (`Cybersecurity • [Group]` or `AI Solutions • [Group]`).
  - H1: Service title (exactly one H1 per page).
  - Cleaned summary copy (omitted if placeholder).
  - Hero CTA button: "Request a Scoping Call" targeting anchor `#inquire`.
- **Main reading column sections**:
  - Modular server components placed under `apps/web/src/components/services/detail/`.
  - Every section renders ONLY when verified real data exists; empty arrays or placeholder bracket tokens (e.g. `[TO BE WRITTEN BY OWNER]`) return `null`.
  - `OverviewSection`: 1-3 paragraphs of overview and technical objectives.
  - `AudienceSection`: "Who This Is For" card grid.
  - `DeliverablesSection`: "Deliverables & Outcomes" checklist.
  - `ProcessSection`: "Engagement Process" sequential steps.
  - `StandardsSection`: Monospace tags for recognized security/compliance frameworks.
  - `WhyPartnerSection`: "Why Organizations Partner With Us" grid populated from raw settings (`home.trustItems`). Omitted if settings return 404, API is unavailable, or fewer than 2 real items remain after cleaning. Never falls back to `lib/fallbacks.ts`.
  - `ServiceFaqSection`: Service-specific FAQ accordion; toggles `aria-expanded` and content visibility.
  - `RelatedServices`: Max 3 services within category or practice, excluding the current service.
  - `InquirySection` (`#inquire`): "Request a Scoping Call" header with `LeadForm`, pre-locking service title and slug.
- **Desktop sidebar card (`ServiceSidebarCard`)**:
  - Sticky at `top-24`, desktop only (`hidden lg:block`). Contains service title, concise prompt, and "Request a Scoping Call" button scrolling to `#inquire`.
- **Structured Data & SEO**:
  - Emits JSON-LD blocks safely serialized via `safeJsonLd` (Unicode-escaping `<`, `>`, `&`).
  - Real data only: `BreadcrumbList`, `Service`, and conditional `FAQPage` (only if $\ge 1$ real FAQ). Never invents ratings, prices, or fake providers.
  - If service overview is placeholder-only, metadata emits `robots: { index: false, follow: false }`.

