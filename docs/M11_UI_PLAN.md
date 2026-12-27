# M11 UI/UX Redesign Implementation Plan

## Overview
Implementation roadmap for improving public site layout, navigation, and content hierarchy using wireframes W1-W4 while strictly preserving the cream/navy/blue design tokens, CSP restrictions, AppLink Turnstile guards, and content honesty rules.

## Global Budgets & Constraints
- Performance & Core Web Vitals: CLS = 0, FCP/LCP prioritized, no Lighthouse score regressions vs baseline.
- Bundle & Complexity: Files <= 300 lines, 0 lint warnings, 0 new npm dependencies.
- CSP Compliance: `img-src 'self' data:`. All artwork/images must be same-origin files under `/public`.
- Navigation Integrity: `AppLink` and `shouldAllowTurnstile` unchanged. Direct anchor links (`#inquire`) stay on-page without full reload.
- Accessibility: Contrast >= 4.5:1 (normal text) and >= 3.0:1 (large text/focus rings). Visible 2px focus rings. Esc closes menus. Full keyboard navigation. `prefers-reduced-motion` honored.
- Responsive breakpoints: Verified at 360px, 768px, 1024px, 1440px with 0 horizontal scroll.

---

## Stage M11-1: Shared Primitives & Contrast Remediation
Fixes color contrast failures across the site and introduces reusable W1/W2 layout primitives.
- **Files to Modify/Create**:
  - `apps/web/src/components/home/CtaPanel.tsx`: Replace colliding `variant="primary" className="bg-lime text-navy"` with `variant="lime"`. Replace secondary button classes to prevent `text-ink` on `bg-navy`.
  - `apps/web/src/components/home/IllustrativeMockup.tsx`: Replace `text-warn-text` on `bg-navy` (2.07:1) with high-contrast token (e.g. `text-amber-300` or custom high-contrast warning `#FCD34D` >= 4.5:1 on `#12284C`).
  - `apps/web/src/components/ui/AngularImageSlot.tsx` (New, <= 120 lines): Reusable clipped image/artwork wrapper implementing W1/W3 angular diagonal edge, decorative triangle SVG accents, and explicit width/height to guarantee 0 CLS.
  - `apps/web/src/components/ui/ValueCard.tsx` (New, <= 90 lines): Reusable W2 card primitive with icon, heading, body, hover background tint, and active bottom accent bar.
- **Tests (Failing-First)**:
  - `apps/web/src/tests/contrast.test.ts`: Add test cases verifying CtaPanel buttons and IllustrativeMockup feed text achieve >= 4.5:1 contrast.
  - `apps/web/src/tests/uiPrimitives.test.tsx`: Test `AngularImageSlot` and `ValueCard` rendering, responsive classes, and a11y attributes.
- **Acceptance Criteria**:
  - All text/background pairs across all components achieve >= 4.5:1 contrast.
  - Vitest contrast test passes with 0 failures.

---

## Stage M11-2: Home Hero (W1) & Methodology (W2)
Replaces 1-column home hero with 50/50 angular hero and refactors methodology steps to value card row.
- **Files to Modify/Create**:
  - `apps/web/src/components/home/HeroSection.tsx`: Rebuild layout into 50/50 desktop grid (stacked mobile). Left: Eyebrow label, 2-line display heading with serif accent, dual paragraph lead, primary CTA button. Right: `AngularImageSlot` embedding local vector artwork (`/images/hero-home.svg`).
  - `apps/web/public/images/hero-home.svg` (New, < 35 KB): Tailored on-brand vector graphic representing cybersecurity telemetry and AI model evaluation.
  - `apps/web/src/components/home/ProcessSteps.tsx`: Refactor grid to use `ValueCard` (W2) structure with hover tint and bottom blue accent bar.
- **Tests (Failing-First)**:
  - `apps/web/src/tests/homeHero.test.tsx`: Verify 2-column structure, single H1 heading, CTA destination, image alt/dimension attributes.
  - `apps/web/src/tests/tabsAndAccordion.test.tsx` & `homeScanner.test.ts`: Verify no forbidden marketing claims or broken claim rules.
- **Acceptance Criteria**:
  - Desktop 50/50 hero layout matches W1 wireframe hierarchy with angular seam.
  - Hero media rule: artwork is >= 65% visible at all desktop breakpoints (mockup covers <= 35% of artwork area; mockup top >= artwork top; zero overlap with content column).
  - Compact mockup variant (`<IllustrativeMockup compact />`) displays top window bar + badge + 3 metric tiles in a single row without console block; full mockup variant preserved for later detailed views.
  - Methodology row reflects W2 raised cards with active hover states.
  - Mobile viewport (360px) stacks cleanly with compact mockup height <= 280px and 0 horizontal overflow.

---

## Stage M11-3: AI Hero & Services Showcase Alignment
Polishes the home services showcase and highlights AI capabilities within existing data models.
- **Files to Modify/Create**:
  - `apps/web/src/components/home/ServicesShowcase.tsx`: Refine category presentation and tab switcher polish. Align cards with W2 card aesthetics.
  - `apps/web/src/components/home/ServiceCard.tsx`: Add subtle hover accent border and ensure uniform card height across grid rows.
  - `apps/web/src/app/services/page.tsx`: Align practice headers and AI section lead banner with the angular brand motifs.
- **Tests (Failing-First)**:
  - `apps/web/src/tests/tabsAndAccordion.test.tsx`: Verify keyboard navigation (arrows/Home/End) and roving tab indices still pass.
  - `apps/web/src/tests/servicesPages.test.tsx`: Verify category headings and card counts remain consistent.
- **Acceptance Criteria**:
  - Showcase renders published security and AI services cleanly without layout jump on tab switch.
  - Tab switcher preserves full WAI-ARIA tablist accessibility.

---

## Stage M11-4: Header, Services Mega Menu (W4) & Mobile Navigation
Upgrades the navigation header into an accessible disclosure mega menu panel and responsive mobile drawer.
- **Files Modified/Created**:
  - `apps/web/src/components/layout/Navbar.tsx`: Server Component data fetch (`getPublicServicesWithFallback` and `getPublicGroupsWithFallback` in parallel), builds `navModel` via `buildNavModel`, passing the same model to `DesktopNav` and `MobileMenu`. Replaced `<Link><Button>` with `<Button href="/contact" variant="primary" size="sm">Get in Touch</Button>`. Removed `Navbar` from `nestedButtonsGuard` allowlist.
  - `apps/web/src/lib/navModel.ts`: Pure function `buildNavModel({ services, groups })`. Derives:
    - `featured`: First service (lowest order, tie by title) of each group, groups ordered by category then group.order, capped at 8 entries.
    - `categories`: Category order from `serviceCategories`, then group.order, service.order, and title. Security split into 2 columns (ceil(n/2) per column), AI into 1 column, capped at 8 entries per column. "View all services" link included.
  - `apps/web/src/lib/serviceIcons.ts`: Static mapping of all 20 `IconKey` values to named Lucide icon imports with fallback `Shield`.
  - `apps/web/src/components/layout/DesktopNav.tsx` & `MegaMenuPanel.tsx`: Disclosure widget (`<button aria-expanded aria-controls="services-mega-menu">`, no `aria-haspopup="true"`, no `role="menu"`). Rendered in HTML with `hidden={!isOpen}` when closed.
    - Breakpoint: `hidden lg:flex`.
    - Left column (3/12): Tinted `bg-cream/70` "Featured services" + up to 8 featured links.
    - Right area (9/12): 3 columns (2 Cybersecurity, 1 AI) with Lucide icon, title, 1-line summary, thin divider, hover tint. Bottom-right: "View all services" link.
    - Interaction: Click toggles; hover opens (mouse pointerType only) with 150ms close debounce (re-entry cancels); Escape closes and restores focus; outside pointerdown closes; blur out closes; ArrowDown on trigger opens and focuses first link; Tab/Shift+Tab walk links in DOM order.
  - `apps/web/src/components/layout/MobileMenu.tsx` & `MobileServicesAccordion.tsx`: Accessible drawer (`lg:hidden`) with focus trap, body scroll lock, Escape return, top-level links (Company, Resources, Contact), and collapsible Services accordion with >= 44px touch targets and 0 horizontal overflow at 360px.
- **Tests & Verification**:
  - `apps/web/src/tests/navModel.test.ts`: Ordering, column splitting, cap limits, determinism, empty categories omitted.
  - `apps/web/src/tests/serviceIcons.test.ts`: Mapping all enum keys and fallback.
  - `apps/web/src/tests/navigation.test.tsx`: Disclosure attributes, keyboard accessibility, hover debounce, mobile accordion.
  - `e2e/tests/mega-menu.spec.ts`: Real-browser hover-gap traversal, real H1 page load, keyboard navigation, 1024px bounds & CSP, mobile & tablet drawer.
- **Acceptance Criteria**:
  - Desktop mega menu adheres strictly to WAI-ARIA disclosure pattern.
  - All nested interactive elements in Navbar eliminated.
  - 0 horizontal overflow across 360px, 768px, 1024px, 1440px viewports.
  - Transferred JS increase on `/` verified <= 10 KB.

---

## Stage M11-5: Reusable Service Template (W3)
Rebuilds `/services/[slug]` hero and content layout with angular media, proof points, and sticky inquiry form.
- **Files to Modify/Create**:
  - `apps/web/src/app/services/[slug]/page.tsx`:
    - Hero: Breadcrumbs, category badge, 2-line title, lead summary paragraph, 3-item checklist proof points (derived from `deliverables` slice), primary anchor CTA linking to `#inquire`. Right column: `AngularImageSlot` with service-specific artwork.
    - Content Column: Rebuilt with W2 card rows for `audience` (Who This Is For) and `processSteps` (Methodology). Deliverables formatted as polished checklist.
    - Sticky Aside: Wrapped with `id="inquire"` anchor and form heading.
  - `apps/web/public/images/hero-service-default.svg` (New, < 30 KB): Standard angular vector artwork for service detail heroes.
- **Tests (Failing-First)**:
  - `apps/web/src/tests/servicesPages.test.tsx`: Update selectors to verify W3 hero elements, breadcrumb aria-current, proof checklist, and lockedService LeadForm binding.
  - Verify Turnstile script tag still renders on server component with `nonce` and without hydration errors.
- **Acceptance Criteria**:
  - Service detail page matches W3 hero layout with angular right edge.
  - CTA smoothly scrolls to `#inquire` on-page without triggering full-page document reload.
  - Empty sections (deliverables, processSteps, faqs) omit cleanly without placeholder gaps.

---

## Stage M11-6: Content Integrity, SEO, E2E Verification & Lighthouse Audit
End-to-end verification across all routes, automated tests, and Lighthouse performance checks.
- **Files to Modify/Create**:
  - `apps/web/src/tests/homeScanner.test.ts`: Verify no forbidden marketing claims or unregistered URLs were introduced.
  - `e2e/tests/turnstile-navigation.spec.ts`: Verify full document load vs client transitions behave correctly across redesigned links.
- **Verification Commands & Checks**:
  - `pnpm --filter @site/shared typecheck && pnpm --filter web typecheck`
  - `pnpm --filter web lint` (0 warnings)
  - `pnpm --filter web test` (All Vitest suites green)
  - `pnpm test:smoke` (Built server smoke tests pass)
  - Lighthouse mobile audit re-run: Verify Home, Services, Company, Resources, Contact meet or exceed baseline.
- **Acceptance Criteria**:
  - All unit, integration, and e2e test suites pass.
  - No contrast regressions; Lighthouse Accessibility scores >= 96 on all pages.
  - Zero TypeScript errors, zero lint warnings.

---

## Risk Register & Mitigations
| Risk | Severity | Mitigation |
|---|---|---|
| Cumulative Layout Shift (CLS) from hero imagery | High | Enforce explicit `width`, `height`, and `aspect-ratio` on `AngularImageSlot` containers |
| AppLink accidental full document reloads | High | Ensure on-page CTAs use relative anchor hashes (`#inquire`), never full paths (`/services/[slug]#inquire`) |
| Mega menu keyboard trap or focus loss | Medium | Strict WAI-ARIA `menu` / `menuitem` patterns with Esc handler and returning focus to trigger |
| Marketing claim scanner violations | Medium | Automated pre-commit scanning with `apps/web/src/tests/homeScanner.test.ts` |
| CSP violation from external SVGs/photos | High | Reject all external CDNs; serve exclusively from same-origin `/public/images/` |

---

## Owner decisions (M11-0 review)
1. Artwork: abstract geometric, brand tokens only.
2. Featured services sidebar: derived from existing data, max 8; M11-4 STEP 0 shows the real list for owner approval.
3. Search icon omitted until a search feature exists.
4. Header CTA label stays "Get in Touch".
5. Home order: Hero -> Our Methodology (existing 4 ProcessSteps, restyled; no 5th step) -> AI hero (links to /services#category-ai) -> Our Services -> TrustStrip -> remaining existing sections.
6. Service pages: only sections backed by real data. Benefits is deferred (optional M11-7, needs owner copy). "Why partner with us" reuses global home.trustItems with bracket-placeholder items filtered out and renders only if >= 2 real items. Deliverables, process steps, audience, standards, FAQs use existing fields. In-page CTA uses a plain <a href="#inquire"> (not a Turnstile path).
7. Mega menu: disclosure pattern (aria-expanded/aria-controls, normal links in tab order, Esc closes + returns focus), visible from lg up; below lg the drawer is used. Lucide icons via an explicit map only (never import * from lucide-react).
8. app/services/[slug]/page.tsx is 301 lines: split into components in M11-5.
