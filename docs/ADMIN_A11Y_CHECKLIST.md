# Admin Accessibility (a11y) Verification Checklist

This document details the manual keyboard and screen-reader accessibility verification requirements for each screen across the administrative application (`apps/admin`).

All items below are marked as **UNVERIFIED (manual)** pending manual verification on physical assistive hardware (NVDA / VoiceOver, physical keyboard, high-contrast display modes).

---

## 1. Global Requirements & Evaluation Criteria

Every screen must satisfy the following baseline WCAG 2.1 AA criteria:
- **Tab Order**: Logical top-to-bottom, left-to-right DOM sequence matching visual reading flow. No keyboard traps; all interactive elements reachable via `Tab` / `Shift+Tab`. Skip-link present to bypass navigation shell (`#main-content`).
- **Focus Return**: Dismissing or completing a modal dialog, drawer, or confirmation popover MUST restore focus to the triggering element (e.g., "Add Service", "Export CSV", "Delete", or mobile menu toggle).
- **Announcements**: Dynamic state changes, error summaries, asynchronous mutation outcomes, and page reloads must be announced to assistive tech via `aria-live="polite"` or `aria-live="assertive"`.
- **44px Targets**: All interactive targets (buttons, links, form inputs, icon buttons) must provide a minimum pointer target size of 44×44 CSS pixels (using `min-h-[44px]` and `min-w-[44px]`).
- **Contrast**: Text contrast ratio ≥ 4.5:1 against backgrounds (≥ 3:1 for large text); interactive component borders and icons ≥ 3:1 (verified against design system tokens: `--color-carbon`, `--color-ink`, `--color-slate` on `--color-white`, `--color-surface`).
- **Reduced Motion**: All animations and transitions must respect `@media (prefers-reduced-motion: reduce)` (instant transitions, zero parallax, no auto-scrolling).

---

## 2. Screen-by-Screen Walkthrough

### 2.1 Login (`/login`)
- **Status**: UNVERIFIED (manual)
- **Primary Landmark / Heading**: Single `<h1>Sign in to Admin Portal</h1>`, inside `<main>`.
- **Tab Order**: Email input -> Password input -> "Sign in" submit button.
- **Focus Return**: On authentication error, focus shifts to error summary alert.
- **Announcements**: `aria-live="assertive"` alert announces login failure or lockouts.
- **44px Targets**: Email/password inputs (`h-11`), submit button (`min-h-[44px]`).
- **Contrast & Motion**: Navy/slate text on white card; spinner respects reduced motion.

### 2.2 MFA Verification (`/mfa`)
- **Status**: UNVERIFIED (manual)
- **Primary Landmark / Heading**: Single `<h1>Two-factor authentication</h1>`, inside `<main>`.
- **Tab Order**: 6-digit TOTP / 16-character backup code input -> "Verify" button -> "Back to login" link.
- **Focus Return**: Invalid code shifts focus to code input with error description.
- **Announcements**: Rate-limit countdown or invalid code announced via `aria-live="assertive"`.
- **44px Targets**: Input code field and verify button ≥ 44px height.
- **Contrast & Motion**: Focus outline 2px solid blue visible in high-contrast mode.

### 2.3 Enrollment & Recovery Codes (`/enroll`, `/enroll/setup`, `/enroll/recovery`)
- **Status**: UNVERIFIED (manual)
- **Primary Landmark / Heading**: Single `<h1>` per stage (Enrollment Introduction -> Setup Authenticator -> Backup Recovery Codes).
- **Tab Order**: Step instructions -> QR Code / Manual Key -> TOTP verification input -> Copy Codes -> Acknowledgment checkbox -> "Continue to Dashboard" button.
- **Focus Return**: "Copy codes" button updates text to "Copied!" and keeps focus on button.
- **Announcements**: "Recovery codes copied to clipboard" announced via live region.
- **44px Targets**: "Copy codes" button and acknowledgment checkbox touch targets ≥ 44px.
- **Contrast & Motion**: Monospace code blocks text contrast 7.2:1 against neutral background.

### 2.4 Dashboard (`/dashboard`)
- **Status**: UNVERIFIED (manual)
- **Primary Landmark / Heading**: Single `<h1>Dashboard</h1>` within `<main id="main-content">`. Global `<nav aria-label="Main">`.
- **Tab Order**: Skip link -> Top header (User profile, Sign out) -> Sidebar nav items -> Metric cards -> Recent audit logs table -> "View all audit logs" link.
- **Focus Return**: N/A (no modal on dashboard).
- **Announcements**: Loading skeleton replaced by metrics cleanly without repeated announcements.
- **44px Targets**: Nav links and card action links styled with `min-h-[44px]`.
- **Contrast & Motion**: Metric values (`text-navy` / `text-ink`) pass 7:1 contrast on white surface.

### 2.5 Services List & Service Form (`/services`, `/services/new`, `/services/:id/edit`)
- **Status**: UNVERIFIED (manual)
- **Primary Landmark / Heading**: List has `<h1>Services</h1>`; Form has `<h1>Create Service</h1>` or `<h1>Edit: [Title]</h1>`.
- **Tab Order**:
  - List: Skip link -> Sidebar -> Search input -> Status filter -> Category filter -> "New service" button -> Reorder up/down buttons -> Service table row actions (Edit, Publish, Archive, Delete).
  - Form: Back link -> Tab navigation (Basics, Overview, Deliverables, Audience, Process, Standards, FAQs, Related, SEO) -> Form fields -> Unsaved changes banner -> Save button -> Cancel button.
- **Focus Return**: Dismissing delete/archive confirmation dialog returns focus to the initiating row action button. Leaving dirty form modal returns focus to last clicked element.
- **Announcements**: Status changes (e.g. "Service published successfully") and reorder operations announced via live status.
- **44px Targets**: Table action buttons, reorder arrows, tab buttons all styled with `min-h-[44px]` and `min-w-[44px]`.
- **Contrast & Motion**: Status badges meet 4.5:1 text contrast requirement.

### 2.6 Category Groups (`/groups`)
- **Status**: UNVERIFIED (manual)
- **Primary Landmark / Heading**: Single `<h1>Service Groups</h1>` within `<main>`.
- **Tab Order**: Search/filter -> "Add group" button -> Group cards / table -> Edit / Delete group buttons.
- **Focus Return**: Create/Edit modal closes and restores focus to "Add group" or row "Edit" button. Delete blocked dialog restores focus to delete trigger.
- **Announcements**: "Group created", "Group updated", or "Cannot delete group with active services" announced.
- **44px Targets**: Group modal inputs, close icon, and submit buttons ≥ 44px.
- **Contrast & Motion**: Group slug badges and counts meet AA contrast.

### 2.7 Leads Inbox & Lead Detail (`/leads`, `/leads/:id`)
- **Status**: UNVERIFIED (manual)
- **Primary Landmark / Heading**: List has `<h1>Leads Inbox</h1>`; Detail has `<h1>[Lead Name]</h1>` (or `<h1>Lead Details</h1>` during loading/error).
- **Tab Order**:
  - List: Status tabs -> Search input -> Date from/to pickers -> Service filter -> "Export CSV" button -> Leads table -> Row view links -> Pagination.
  - Detail: Back to Leads link -> Status dropdown selector -> Notes textarea -> "Add note" button -> Notes timeline -> "Delete lead" button.
- **Focus Return**: Delete confirmation dialog closes and returns focus to "Delete lead" button or redirects to list with focus on heading.
- **Announcements**: "Status updated to in_review", "Note added", "Export rate limit exceeded" announced via polite/assertive regions.
- **44px Targets**: Status dropdown, Export button, Delete button, and Pagination controls ≥ 44px.
- **Contrast & Motion**: Form labels and table data pass contrast checks.

### 2.8 Content & Settings Editors (`/settings`, `/settings/:key`)
- **Status**: UNVERIFIED (manual)
- **Primary Landmark / Heading**: List has `<h1>Site Content & Configuration</h1>`; Editor has `<h1>Edit Setting: [Name]</h1>`.
- **Tab Order**: Settings table edit links -> Form field inputs -> Repeatable list item Add/Move up/Move down/Remove buttons -> Save Changes -> Cancel.
- **Focus Return**: Moving or removing repeatable item focuses the adjacent item or "Add item" button.
- **Announcements**: Validation error summary announced upon failed submission; successful PUT announced.
- **44px Targets**: Repeatable list move/remove buttons and input fields meet 44px target sizes.
- **Contrast & Motion**: Form help text meets 4.5:1 contrast ratio against card backgrounds.

### 2.9 Team Management (`/team`)
- **Status**: UNVERIFIED (manual)
- **Primary Landmark / Heading**: Single `<h1>Team</h1>`.
- **Tab Order**: "Add member" button -> Team table/cards -> Edit member -> Delete member.
- **Focus Return**: Add/Edit modal trap focus within dialog; on close, focus returns to triggering button.
- **Announcements**: "Team member added" / "Team member updated" announced via polite region.
- **44px Targets**: Action buttons and modal inputs ≥ 44px.
- **Contrast & Motion**: Bio text and role badges meet AA contrast.

### 2.10 Frequently Asked Questions (`/faqs`)
- **Status**: UNVERIFIED (manual)
- **Primary Landmark / Heading**: Single `<h1>FAQ</h1>`.
- **Tab Order**: Category filter -> "New FAQ" button -> FAQ table rows -> Edit / Delete buttons.
- **Focus Return**: Add/Edit modal closes and returns focus to triggering button.
- **Announcements**: FAQ created/updated/deleted announcement via live region.
- **44px Targets**: Expand/collapse buttons, edit/delete triggers ≥ 44px.
- **Contrast & Motion**: Answers and question text meet contrast standards.

### 2.11 Admin Users & Invitation (`/users`)
- **Status**: UNVERIFIED (manual)
- **Primary Landmark / Heading**: Single `<h1>Users</h1>`.
- **Tab Order**: "Invite administrator" button -> Users table -> Deactivate/Activate toggle -> Reset MFA button.
- **Focus Return**:
  - Invite User modal closes -> focus returns to "Invite administrator" button.
  - One-time enrollment token dialog closes -> focus returns to "Invite administrator" button.
  - Reset MFA confirmation modal closes -> focus returns to "Reset MFA" button for that user.
- **Announcements**: "Invitation created: one-time token displayed below" announced to screen reader.
- **44px Targets**: Toggle switches, Reset MFA buttons, and modal action buttons meet 44px minimum target sizes.
- **Contrast & Motion**: User role and status badges meet 4.5:1 contrast.

### 2.12 Audit Log (`/audit-logs`)
- **Status**: UNVERIFIED (manual)
- **Primary Landmark / Heading**: Single `<h1>Audit Log</h1>`.
- **Tab Order**: Action filter -> Target type filter -> Actor ID filter -> Date range -> Audit table rows -> JSON metadata expand buttons -> Pagination.
- **Focus Return**: Expanding/collapsing metadata preserves keyboard focus on the disclosure toggle.
- **Announcements**: Filter updates and pagination changes announced cleanly.
- **44px Targets**: Disclosure toggles, filter dropdowns, and pagination buttons ≥ 44px.
- **Contrast & Motion**: Monospace actor IDs and timestamps satisfy WCAG AA contrast.

### 2.13 Account Profile (`/profile`)
- **Status**: UNVERIFIED (manual)
- **Primary Landmark / Heading**: Single `<h1>Account Profile</h1>`.
- **Tab Order**: User info section -> Change Password inputs (Current, New, Confirm) -> "Update Password" button -> Active Sessions list -> "Revoke session" buttons -> "Sign out all other sessions" button.
- **Focus Return**: Revoke session confirmation dialog closes and returns focus to triggering revoke button.
- **Announcements**: "Password updated successfully" and "Session revoked" announced via live region.
- **44px Targets**: Password update submit button and revoke session triggers ≥ 44px.
- **Contrast & Motion**: "Current session" badge and security notices meet AA contrast.

---

## 3. Automated Test Coverage & Limitations

Automated testing for headings and landmarks is implemented in `apps/admin/src/tests/pageHeadingsAndLandmarks.test.tsx`.
- **Verified by Test**:
  - Every administrative route mounts exactly one `<h1>` element.
  - Layout shell provides labelled navigation landmarks (`<nav aria-label="Main">`) and a designated main landmark (`<main id="main-content">`).
- **Limitations of Automated Testing**:
  - Automated tests running in jsdom cannot evaluate actual accessibility tree audio announcements of screen readers (e.g. JAWS, NVDA, Apple VoiceOver).
  - Target sizes (`min-h-[44px]`) and computed contrast ratios require layout rendering engines and must be manually verified in a real browser.
