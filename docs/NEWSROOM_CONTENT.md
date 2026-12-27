# Newsroom Content & Curation Guidelines

This document specifies the editorial standards, content honesty rules, categorization, severity criteria, and lifecycle management for curated news items in the Newsroom.

---

## 1. Editorial Scope & Honesty Rules

The Newsroom provides a curated stream of verified cybersecurity intelligence and advisories.

### What Belongs:
- **Factual Cybersecurity Events**: Confirmed security incidents, state-sponsored campaigns, and ransomware attacks with public post-mortems or advisories.
- **Vulnerability & CVE Disclosures**: Critical and high-severity CVEs, zero-day vulnerabilities, proof-of-concept releases affecting enterprise systems, and vendor security patches.
- **Threat Actor Research**: Technical analyses of adversary tactics, techniques, and procedures (TTPs) published by recognized security research units.
- **Major Infrastructure & Supply Chain Disclosures**: Systemic supply-chain package compromises (npm, PyPI, etc.) and major cloud/infrastructure outages caused by security incidents.

### What Does NOT Belong:
- **Vendor Marketing & PR**: Product launches, "best vendor" awards, partnership press releases, or commercial sales promotions.
- **Speculative Opinions**: Unverified rumors, unsourced social media claims, or sensationalized predictions.
- **Generic IT News**: General technology announcements, consumer hardware reviews, or routine software updates unrelated to security.
- **Synthetic or Placeholder Content**: Never create fictitious news items or test cards. Zero bracket placeholders (`[COMPANY_NAME]`, `[STAT]`, etc.) are permitted.

---

## 2. Quality Bar & Verification Standards

1. **Original Source Linking**:
   - The `sourceUrl` must link directly to the primary advisory, CVE notice, CERT alert, or original investigative reporting.
   - Secondary aggregators or clickbait reprints should be avoided when primary sources are available.
   - All source URLs must strictly use the `https://` protocol. Localhost, RFC 1918 private IPs, credential-bearing URLs (`user:pass@`), and tracking parameters should be excluded.

2. **Factual, Concise Titles**:
   - Length: 1 to 140 characters.
   - Avoid sensationalist phrasing or clickbait headings.
   - State the affected entity, vulnerability/technique, and core impact clearly (e.g., *"CISA Adds CVE-2024-XXXX to Known Exploited Vulnerabilities Catalog"*).

3. **Original Summaries (Never Copy-Paste)**:
   - Length: 1 to 500 characters.
   - Summaries must be written in our own words by editorial staff.
   - Do not copy and paste full paragraphs from external publications to respect copyright and maintain editorial consistency.
   - Rendered as plain text: no HTML tags and no Markdown formatting.

---

## 3. Categories & Taxonomy

Every news item must be assigned one of the five standard categories:

| Category Slug | Display Name | Scope |
| :--- | :--- | :--- |
| `threat-intel` | Threat Intel | Active campaigns, adversary profiling, APT activities, and incident investigations. |
| `vulnerability` | Vulnerability | CVE publications, zero-day advisories, and patch notifications. |
| `industry` | Industry News | Significant regulatory updates (e.g., SEC, NIS2), industry mergers, legal actions, or compliance mandates. |
| `exploit` | Exploits & Tools | Proof-of-concept releases, novel exploitation techniques, or weaponized tools. |
| `research` | Research | Deep-dive vulnerability analysis, cryptography research, academic papers, and reverse engineering notes. |

---

## 4. Severity Assessment Matrix

Severity helps readers prioritize critical disclosures. Items in `industry` or broad `research` may omit severity (`none` / null).

| Severity | Technical Definition | Example Scenarios |
| :--- | :--- | :--- |
| `critical` | Active zero-day exploitation, unauthenticated remote code execution (RCE) on default configurations, or systemic critical infrastructure compromise. | Log4Shell (CVE-2021-44228), MOVEit Transfer zero-day (CVE-2023-34362). |
| `high` | High CVSS ($\ge 7.0$) vulnerability with public exploit or active exploitation in limited environments; privilege escalation to root/SYSTEM without domain boundaries. | FortiOS SSL-VPN RCE, actively targeted enterprise edge router flaws. |
| `medium` | Significant flaw requiring user interaction, local access, or authenticated privileges; routine monthly patch Tuesday advisories without known in-the-wild exploitation. | Authenticated stored XSS, privilege escalation requiring local operator account. |
| `low` | Defense-in-depth improvements, minor information disclosures, or configuration hardening recommendations. | Deprecated cipher suite alerts, minor protocol banner leakage. |
| *(none)* | General industry reports, policy guidelines, threat landscape overviews, or educational writeups. | Annual threat reports, regulatory reporting deadlines. |

---

## 5. Lifecycle & Publishing Workflow

```
[Draft State] ──(Admin Review & Validation)──> [Publish]
     │                                            │
     │ (Invisible to Public)                      │ (Triggers Next.js Revalidation)
     ▼                                            ▼
- Excluded from /newsroom                   - Visible on /newsroom
- Excluded from sitemap.xml                 - Included in sitemap.xml
- Resources Menu: "Coming soon"             - Resources Menu: Active Link
```

1. **Draft Creation**:
   - Admins enter Title, Category, Summary, Source URL, and optional Severity.
   - URL uniqueness is enforced by the API (`sourceUrl` must not duplicate an existing active item).
   - Saved as `status: 'draft'`. Remains completely hidden from the public website and sitemap.

2. **Publishing**:
   - Requires valid title, summary, sourceUrl, category, and no bracket placeholders.
   - Sets `status: 'published'` and records `publishedAt` timestamp.
   - Sends an HMAC-signed revalidation webhook to the web app (`/api/revalidate`), revalidating:
     - `/` (homepage)
     - `/newsroom` (feed listing)
     - `/sitemap.xml` (SEO indexing)
   - When the first item is published, the Resources menu automatically activates the "Newsroom" link.

3. **Unpublishing & Archiving**:
   - Admin unpublishes the item back to `draft`.
   - Sends the revalidation webhook immediately.
   - If 0 items remain published, `/newsroom` serves an honest empty state with `noindex, nofollow`, and the Resources menu automatically returns to the "Coming soon" state.

4. **Deletion**:
   - Soft or hard removal via Admin UI.
   - Revalidation webhook updates public cache immediately.
