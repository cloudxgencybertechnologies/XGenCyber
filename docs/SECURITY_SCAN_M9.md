# OWASP ZAP Baseline Security Scan Report (M9-3)

**Scan Date**: 2026-10-23  
**Scanner**: OWASP ZAP 2.16.1 via Docker container  
**Image Digest**: `ghcr.io/zaproxy/zaproxy@sha256:5ccfff9a411743ab2615136a2edd7416bec9ce41572fa94e935df38c14adb2b6`  
**Scan Mode**: Baseline passive scan (`zap-baseline.py -I`)  
**Scope**: Unauthenticated, passive, local-only scan targeting built apps (`localhost:3000` Web, `localhost:4000` API, `localhost:5173` Admin). No active attacks, fuzzing, or authenticated sessions.

---

## 1. Web Application Scan Results (Target: `http://localhost:3000`)

### Summary Counts
- **FAIL-NEW**: 0
- **FAIL-INPROG**: 0
- **WARN-NEW**: 8
- **WARN-INPROG**: 0
- **INFO**: 0
- **IGNORE**: 0
- **PASS**: 60
- **Total URLs Crawled**: 36

### Warnings & Alerts

#### 1. Cross-Domain JavaScript Source File Inclusion [10017]
- **Risk Level**: Low
- **Total URLs**: 4
- **URLs**:
  1. `http://host.docker.internal:3000/contact` (200 OK)
  2. `http://host.docker.internal:3000/contact?company=ZAP&consent=on&email=zaproxy%40example.com&interestCategory=security&message=Zaproxy+alias+impedit+expedita+quisquam+pariatur+exercitationem.+Nemo+rerum+eveniet+dolores+rem+quia+dignissimos.&name=ZAP&phone=9999999999&q_hx7=ZAP&serviceSlug=cloud-penetration-testing` (200 OK)
  3. `http://host.docker.internal:3000/services/cloud-penetration-testing` (200 OK)
  4. `http://host.docker.internal:3000/services/cloud-penetration-testing?company=ZAP&consent=on&email=zaproxy%40example.com&interestCategory=security&message=Zaproxy+alias+impedit+expedita+quisquam+pariatur+exercitationem.+Nemo+rerum+eveniet+dolores+rem+quia+dignissimos.&name=ZAP&phone=9999999999&q_hx7=ZAP` (200 OK)

#### 2. X-Content-Type-Options Header Missing [10021]
- **Risk Level**: Low
- **Total URLs**: 5
- **URLs**:
  1. `http://host.docker.internal:3000/_next/static/media/70bc3e132a0a741e-s.p.3t6q91iet4nsy.woff2` (200 OK)
  2. `http://host.docker.internal:3000/_next/static/media/7ebf22b5a21034f8-s.p.3j3877k49yy0l.woff2` (200 OK)
  3. `http://host.docker.internal:3000/_next/static/media/83afe278b6a6bb3c-s.p.2bn3s6zvc0dyp.woff2` (200 OK)
  4. `http://host.docker.internal:3000/robots.txt` (200 OK)
  5. `http://host.docker.internal:3000/sitemap.xml` (200 OK)

#### 3. Information Disclosure - Sensitive Information in URL [10024]
- **Risk Level**: Informational
- **Total URLs**: 2
- **URLs**:
  1. `http://host.docker.internal:3000/contact?company=ZAP&consent=on&email=zaproxy%40example.com&interestCategory=security&message=Zaproxy+alias+impedit+expedita+quisquam+pariatur+exercitationem.+Nemo+rerum+eveniet+dolores+rem+quia+dignissimos.&name=ZAP&phone=9999999999&q_hx7=ZAP&serviceSlug=cloud-penetration-testing` (200 OK)
  2. `http://host.docker.internal:3000/services/cloud-penetration-testing?company=ZAP&consent=on&email=zaproxy%40example.com&interestCategory=security&message=Zaproxy+alias+impedit+expedita+quisquam+pariatur+exercitationem.+Nemo+rerum+eveniet+dolores+rem+quia+dignissimos.&name=ZAP&phone=9999999999&q_hx7=ZAP` (200 OK)

#### 4. User Controllable HTML Element Attribute (Potential XSS) [10031]
- **Risk Level**: Informational
- **Total URLs**: 3
- **URLs**:
  1. `http://host.docker.internal:3000/contact?company=ZAP&consent=on&email=zaproxy%40example.com&interestCategory=security&message=Zaproxy+alias+impedit+expedita+quisquam+pariatur+exercitationem.+Nemo+rerum+eveniet+dolores+rem+quia+dignissimos.&name=ZAP&phone=9999999999&q_hx7=ZAP&serviceSlug=cloud-penetration-testing` (200 OK)
  2. `http://host.docker.internal:3000/contact?company=ZAP&consent=on&email=zaproxy%40example.com&interestCategory=security&message=Zaproxy+alias+impedit+expedita+quisquam+pariatur+exercitationem.+Nemo+rerum+eveniet+dolores+rem+quia+dignissimos.&name=ZAP&phone=9999999999&q_hx7=ZAP&serviceSlug=cloud-penetration-testing` (200 OK)
  3. `http://host.docker.internal:3000/services/cloud-penetration-testing?company=ZAP&consent=on&email=zaproxy%40example.com&interestCategory=security&message=Zaproxy+alias+impedit+expedita+quisquam+pariatur+exercitationem.+Nemo+rerum+eveniet+dolores+rem+quia+dignissimos.&name=ZAP&phone=9999999999&q_hx7=ZAP` (200 OK)

#### 5. Non-Storable Content [10049]
- **Risk Level**: Informational
- **Total URLs**: 9 (showing first 5)
- **URLs**:
  1. `http://host.docker.internal:3000/` (200 OK)
  2. `http://host.docker.internal:3000/privacy` (200 OK)
  3. `http://host.docker.internal:3000/.well-known/security.txt` (200 OK)
  4. `http://host.docker.internal:3000/_next/static/chunks/2yfc-coskn_kw.css` (200 OK)
  5. `http://host.docker.internal:3000/_next/static/media/70bc3e132a0a741e-s.p.3t6q91iet4nsy.woff2` (200 OK)

#### 6. Permissions Policy Header Not Set [10063]
- **Risk Level**: Informational
- **Total URLs**: 5
- **URLs**:
  1. `http://host.docker.internal:3000/_next/static/chunks/0ymya5ojmq44j.js` (200 OK)
  2. `http://host.docker.internal:3000/_next/static/chunks/13hy86n4-nazi.js` (200 OK)
  3. `http://host.docker.internal:3000/_next/static/chunks/1w2crajq_c95y.js` (200 OK)
  4. `http://host.docker.internal:3000/_next/static/chunks/2syz8kgiq5-r7.js` (200 OK)
  5. `http://host.docker.internal:3000/_next/static/chunks/3f3utqimgxajo.js` (200 OK)

#### 7. Sub Resource Integrity Attribute Missing [90003]
- **Risk Level**: Low
- **Total URLs**: 4
- **URLs**:
  1. `http://host.docker.internal:3000/contact` (200 OK)
  2. `http://host.docker.internal:3000/contact?company=ZAP&consent=on&email=zaproxy%40example.com&interestCategory=security&message=Zaproxy+alias+impedit+expedita+quisquam+pariatur+exercitationem.+Nemo+rerum+eveniet+dolores+rem+quia+dignissimos.&name=ZAP&phone=9999999999&q_hx7=ZAP&serviceSlug=cloud-penetration-testing` (200 OK)
  3. `http://host.docker.internal:3000/services/cloud-penetration-testing` (200 OK)
  4. `http://host.docker.internal:3000/services/cloud-penetration-testing?company=ZAP&consent=on&email=zaproxy%40example.com&interestCategory=security&message=Zaproxy+alias+impedit+expedita+quisquam+pariatur+exercitationem.+Nemo+rerum+eveniet+dolores+rem+quia+dignissimos.&name=ZAP&phone=9999999999&q_hx7=ZAP` (200 OK)

#### 8. Cross-Origin-Embedder-Policy Header Missing or Invalid [90004]
- **Risk Level**: Informational
- **Total URLs**: 7 (showing first 5)
- **URLs**:
  1. `http://host.docker.internal:3000/sitemap.xml` (200 OK)
  2. `http://host.docker.internal:3000/sitemap.xml` (200 OK)
  3. `http://host.docker.internal:3000/.well-known/security.txt` (200 OK)
  4. `http://host.docker.internal:3000/_next/static/media/70bc3e132a0a741e-s.p.3t6q91iet4nsy.woff2` (200 OK)
  5. `http://host.docker.internal:3000/_next/static/media/7ebf22b5a21034f8-s.p.3j3877k49yy0l.woff2` (200 OK)

---

## 2. API Application Scan Results (Target: `http://localhost:4000`)

### Summary Counts
- **FAIL-NEW**: 0
- **FAIL-INPROG**: 0
- **WARN-NEW**: 0
- **WARN-INPROG**: 0
- **INFO**: 0
- **IGNORE**: 0
- **PASS**: 67
- **Total URLs Crawled/Scanned**: 20 (including `/api/v1/health`, `/api/v1/public/groups`, `/api/v1/public/services`, `/api/v1/public/services/cloud-penetration-testing`, `/api/v1/public/settings`, `/api/v1/public/team`, `/api/v1/public/faqs`)

### Warnings & Alerts
None. Zero WARN or FAIL alerts reported. All 67 applicable passive scan rules passed.

---

## 3. Admin Application Scan Results (Target: `http://localhost:5173`)

### Summary Counts
- **FAIL-NEW**: 0
- **FAIL-INPROG**: 0
- **WARN-NEW**: 4
- **WARN-INPROG**: 0
- **INFO**: 0
- **IGNORE**: 0
- **PASS**: 64
- **Total URLs Crawled**: 7

### Warnings & Alerts

#### 1. Information Disclosure - Suspicious Comments [10027]
- **Risk Level**: Informational
- **Total URLs**: 1
- **URLs**:
  1. `http://host.docker.internal:5173/assets/index-BZdN47Ea.js` (200 OK)

#### 2. Non-Storable Content [10049]
- **Risk Level**: Informational
- **Total URLs**: 6 (showing first 5)
- **URLs**:
  1. `http://host.docker.internal:5173` (200 OK)
  2. `http://host.docker.internal:5173/robots.txt` (200 OK)
  3. `http://host.docker.internal:5173/sitemap.xml` (200 OK)
  4. `http://host.docker.internal:5173/assets/Alert-C1AYGkIk.js` (200 OK)
  5. `http://host.docker.internal:5173/assets/index-BZdN47Ea.js` (200 OK)

#### 3. Modern Web Application [10109]
- **Risk Level**: Informational
- **Total URLs**: 1
- **URLs**:
  1. `http://host.docker.internal:5173/robots.txt` (200 OK)

#### 4. Cross-Origin-Embedder-Policy Header Missing or Invalid [90004]
- **Risk Level**: Informational
- **Total URLs**: 3
- **URLs**:
  1. `http://host.docker.internal:5173` (200 OK)
  2. `http://host.docker.internal:5173/robots.txt` (200 OK)
  3. `http://host.docker.internal:5173/sitemap.xml` (200 OK)

---

## 4. Triage Analysis & Remediation Strategy

### A. Web Application Findings

> [!NOTE]
> **M9-5 Re-Scan Status**: Docker daemon is currently not running in the local Windows environment (`open //./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified`). Containerized re-scan via `scripts/zapBaseline.ps1` is deferred until Docker daemon is active. Fixes for alerts 10021, 10024, and 10031 have been verified locally via automated test assertions in `scripts/smokeTest.ts` and `apps/web/src/tests/leadFormMethod.test.tsx` pending Docker re-scan.

| Rule ID | Finding | Classification | Evidence & Impact | Status & Remediation |
|---|---|---|---|---|
| **10017** | Cross-Domain JS Inclusion | **Informational** (Expected 3rd Party) | Cloudflare Turnstile CAPTCHA (`challenges.cloudflare.com/turnstile/v0/api.js`) loaded on `/contact` and `/services/*`. Explicitly permitted by CSP (`script-src 'self' 'nonce-...' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com`). | Expected third-party anti-bot provider. |
| **10021** | X-Content-Type-Options Missing | **Resolved in M9-5** | `x-content-type-options: nosniff` was emitted on all page HTML by `proxy.ts`, but omitted on static media chunks (`.woff2`) and route handlers (`robots.txt`, `sitemap.xml`) served directly by Next.js. Configured static route headers in `apps/web/next.config.ts`. | verified via smokeTest.ts and leadFormMethod.test.tsx pending Docker re-scan |
| **10024** | Sensitive Info in URL | **Resolved in M9-5** | ZAP spider generated a GET request with form inputs in query string (`?email=...&phone=...`). In production, LeadForm uses client-side fetch `POST /api/v1/public/leads` with JSON body. Added `method="post"` to fallback HTML `<form>` tag in `apps/web/src/components/form/LeadForm.tsx`. | verified via smokeTest.ts and leadFormMethod.test.tsx pending Docker re-scan |
| **10031** | User Controllable Attribute (XSS) | **Resolved in M9-5** | ZAP reflected test values into input attributes via unhydrated GET submit. Adding `method="post"` prevents GET reflection. React standard JSX attribute encoding and CSP strict nonce + `'self'` prevent injection. | verified via smokeTest.ts and leadFormMethod.test.tsx pending Docker re-scan |
| **10049** | Non-Storable Content | **Informational** (Design intent) | SSR responses emit `Cache-Control: private, no-cache, no-store` to prevent caching unique per-request CSP nonces across users. | Intentional security control for dynamic nonces. |
| **10063** | Permissions Policy Missing | **False Positive** | Flagged on static JS chunks (`_next/static/chunks/*.js`). Document responses (`/`, `/contact`) contain full `permissions-policy: camera=(), ...`. | Permissions policy only applies to document contexts. |
| **90003** | SRI Attribute Missing | **Informational** (Expected 3rd Party) | Flagged on Turnstile script. Cloudflare documentation explicitly advises against SRI because script contents rotate dynamically for anti-bot defense. | Cloudflare does not support static SRI on `api.js`. |
| **90004** | COEP Header Missing | **Informational** | COEP (`require-corp`) is not enabled on public static pages. COEP is not needed without SharedArrayBuffer and would block Turnstile if misconfigured. | Not required for public marketing website. |

#### Detailed Forensic Analysis of Alerts 10024 & 10031
- **Report Status**: `security-reports/web/report.json` was generated during M9-3 as an ephemeral scan artifact and is gitignored per project security policy; it is not retained on disk.
- **Trigger Condition**: In M9-3, ZAP crawler submitted unhydrated `<form>` elements on `/contact` and `/services/*` using HTTP GET, creating URLs with appended query parameters: `?company=ZAP&consent=on&email=zaproxy%40example.com&interestCategory=security&message=...&name=ZAP&phone=9999999999&q_hx7=ZAP&serviceSlug=cloud-penetration-testing`.
- **Reflection Verification (Safe)**: Code inspection confirms that **no user-supplied query values are reflected into HTML attributes**:
  - `apps/web/src/app/contact/page.tsx:48-55` reads only `searchParams.service`, strictly validates via `SlugSchema.safeParse`, and verifies it matches an existing service slug. Unmatched values default to `''`. Form fields (`name`, `email`, `phone`, `company`, `message`, `consent`) are never read from `searchParams`.
  - `apps/web/src/app/services/[slug]/page.tsx` does not read `searchParams`.
  - `apps/web/src/components/form/LeadForm.tsx` uses controlled React state initialized to empty strings.
  - Alert 10031 was a passive rule heuristic match: ZAP saw query parameter names matching static input attributes (`name="company"`, `name="email"`, etc.) in the server-rendered HTML.
  - The underlying GET submission behavior is prevented in M9-5 by setting explicit `method="post"` on `<form>` in `LeadForm.tsx` (verified via `apps/web/src/tests/leadFormMethod.test.tsx`).

### B. API Application Findings

Zero findings (`FAIL-NEW: 0`, `WARN-NEW: 0`, `PASS: 67`).  
The Express API emits all required security headers across all endpoints (`Helmet`, strict `nosniff`, `default-src 'none'`, `X-Frame-Options: DENY`, `no-store`).

### C. Admin Application Findings

| Rule ID | Finding | Classification | Evidence & Impact | Remediation (Do Not Implement) |
|---|---|---|---|---|
| **10027** | Suspicious Comments | **False Positive** | Generic strings in bundled libraries (e.g. `select` in vendor chunks). No credentials or private tokens present. | Optional: configure Vite minifier `legalComments: 'none'`. |
| **10049** | Non-Storable Content | **Informational** (Design intent) | `Cache-Control: no-store, no-cache, must-revalidate` on HTML shell and error fallbacks ensures fresh session/auth state. | None; intentional security control for admin console. |
| **10109** | Modern Web Application | **Informational** | Informational detection indicating SPA architecture. | None; purely informational. |
| **90004** | COEP Header Missing | **Informational** | Admin shell uses COOP and CORP `same-origin`, but omits COEP. SharedArrayBuffer is not used. | None required. |

### D. Deployment & Environment Context Notes
1. **Localhost HTTP vs HTTPS (HSTS)**: Scans were executed over HTTP on local addresses (`http://host.docker.internal`). While `Strict-Transport-Security` headers are emitted with `max-age=63072000`, HSTS is only active over HTTPS in production.
2. **Turnstile Test Key**: The web scan ran with `RELEASE_BUILD=0` and Cloudflare test site key `1x00000000000000000000AA`. In production builds, `RELEASE_BUILD=1` strictly rejects test keys.
