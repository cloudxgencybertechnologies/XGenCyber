# Operator Guide: Managing Client Testimonials (M12-6)

This guide documents the editorial standards, permission requirements, and management procedures for client testimonials displayed on the public website (`/testimonials`) and the home page featured strip.

---

## 1. Core Principles & Content Honesty

In accordance with our strict Content Honesty rules:
1. **Written Permission Required**: Every testimonial published on the website must be accompanied by explicit, verifiable written permission from the client or authorized organization representative.
2. **Quote Accuracy**: Quotes must reflect authentic client feedback. Minor typo or punctuation corrections are permissible only if they preserve original meaning and receive client sign-off.
3. **No Composite Quotes**: Never merge statements from multiple individuals or distinct engagements into a single quote.
4. **No Incentives**: Testimonials must be given freely. No paid compensation, fee discounts, gifts, or reciprocal promotional arrangements may be exchanged for a testimonial.
5. **No Fake Badges or Ratings**: The site never displays star ratings, review counts, or Schema.org AggregateRating/Review structured data, which would imply external aggregation or audit.

---

## 2. Anonymity & Confidentiality

Many clients in cybersecurity and defense work under non-disclosure agreements or strict confidentiality requirements:
- **Anonymous Mode**: When a client consents to their quote being shared but prefers not to be publicly named, mark the testimonial as **Publish Anonymously**.
- **Public API Redaction**: The public API and web rendering omit the author name entirely when marked anonymous (`displayName: null`). The client name is never sent in HTML or API responses.
- **Client Role & Organization**: Generic roles (e.g. "CISO", "Head of Security Architecture") and generalized sectors (e.g. "Fintech Infrastructure", "Enterprise Healthcare") may be included if approved by the client.

---

## 3. Permission Workflow & Verification

1. **Obtaining Consent**: Secure written authorization via signed release form or formal corporate email before entering the record into the Admin Panel.
2. **Permission Confirmation in Admin**:
   - The checkbox `Written Permission Confirmed` must be checked before a testimonial can be published.
   - A non-empty internal reference note (`permissionNote`) must be provided (e.g., `Signed release form on file (ref: REL-2026-104)` or `Email approval from client VP on 2026-10-18`).
   - The permission note is strictly internal and is NEVER exposed on public API endpoints or public web pages.
3. **Prompt Revocation / Removal**:
   - If a client requests removal or revokes consent, an administrator must immediately unpublish or delete the testimonial.
   - The Next.js on-demand revalidation webhook purges `/testimonials` and `/` instantly.

---

## 4. Home Page Featured Strip

- A maximum of **3 testimonials** may be marked as `featured: true` simultaneously.
- The server enforces this constraint upon create, update, and publish.
- If no testimonials are featured, the home page featured section is omitted entirely (no empty placeholder cards).

---

## 5. Admin Panel Operations

1. Navigate to **Testimonials** in the admin navigation (`/testimonials`).
2. Click **New Testimonial** to open the modal:
   - **Quote**: Plain text between 20 and 500 characters. No placeholder brackets (`[COMPANY_NAME]`) or sample strings.
   - **Author Name**: Full client name (required unless anonymous is checked).
   - **Author Role**: Client job title (e.g. "Chief Information Security Officer").
   - **Organization**: Company name (optional).
   - **Related Service**: Link to a catalog service slug (optional).
   - **Permission Confirmed & Note**: Verify written consent reference.
   - **Feature on Home**: Toggle featured placement.
   - **Sort Order**: Integer for ordering (lower numbers appear first).
3. Testimonials start in **Draft** status. Review the live preview card in the modal.
4. Click **Publish** to make visible on `/testimonials`.
5. Click **Unpublish** or **Delete** with confirmation dialogs at any time.

