# PRD — [COMPANY_NAME] website

## 1. Purpose
Present [COMPANY_NAME]'s services clearly, build trust, and turn visitors into leads. The services are the main product of the site.

## 2. Positioning
Working line: "We build AI, and we keep it secure." (editable by admin). Security and AI are presented as two equal pillars.

## 3. Roles
| Role | Account | Permissions |
|---|---|---|
| Visitor | none | Read public pages. Submit the contact/quote form. |
| Admin | invite-only, MFA required | Full control: services, groups, content, team, FAQ, leads, settings, other admins, audit log. |
| Editor (reserved) | not implemented in v1 | Role value exists in the data model so it can be added later. No UI or permissions in v1. |

There is NO public signup, NO visitor login, NO "forgot password" that reveals whether an email exists.

## 4. Admin access
- Admin lives on its own subdomain: admin.[DOMAIN]. No link to it appears anywhere on the public site.
- Admin pages send X-Robots-Tag: noindex. Do not list the admin URL in robots.txt or sitemap.
- Optional extra layer (outside the code): Cloudflare Access or an IP allowlist.

## 5. Public site pages (apps/web)
1. Home
2. Services overview (two groups: Security, AI Solutions)
3. Service detail (one template, data-driven from the database)
4. Company (story, principles, approach, team, careers panel)
5. Contact / Book a consultation (form)
6. Resources (placeholder page in v1; posts are v2)
7. Privacy, Terms, 404, error page
8. /.well-known/security.txt, robots.txt, sitemap.xml

## 6. Admin features (apps/admin)
1. Login with email + password + TOTP code
2. Dashboard: new leads count, recent changes, services by status
3. Services manager: list, create, edit, reorder, draft/publish, preview
4. Groups manager (sub-groups inside Security and AI)
5. Leads inbox: filter, status, internal notes, CSV export, delete
6. Content: home sections, FAQ, team members, company details, public settings
7. Users: invite admin, deactivate admin, view active sessions
8. Security: change password, reset own MFA (requires re-authentication), view audit log

## 7. Lead flow
Visitor submits form (service pre-filled when coming from a service page) → server validates, checks Turnstile and rate limits → lead saved → email notification sent to configured recipients → admin contacts the person and updates status.

## 8. Non-goals for v1 (do NOT build)
- Visitor accounts, social login, comments
- File uploads of any kind
- Online payments, pricing calculators
- Blog/Resources posts (placeholder page only)
- Multi-language support
- Live chat, chatbots
- Editor role permissions
- Any AI feature running on the website itself

## 9. Quality targets
- Lighthouse: Performance, Accessibility, Best Practices, SEO all 90+ on the public pages.
- WCAG 2.2 AA: contrast, keyboard navigation, visible focus, labels, reduced-motion support.
- Mobile-first, responsive at 390 / 768 / 1024 / 1280 / 1440.

## 10. Open questions (owner must answer; agents must ask, not guess)
- [COMPANY_NAME], [DOMAIN], logo, legal entity name and address
- Contact email, phone, response-time promise
- Real certifications and credentials (if any)
- Whether to merge the three training services into one
- Lead retention period ([RETENTION_MONTHS])
- Privacy policy and Terms text (legal review)
- Hosting provider
