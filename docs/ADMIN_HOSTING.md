# Admin Hosting & Reverse Proxy Specification

This document specifies the exact production web server and reverse proxy requirements for hosting the admin single-page application (`apps/admin/dist`) on `https://admin.[DOMAIN]`.

---

## 1. Production HTTP Response Headers

Every response served by the admin reverse proxy or static web server must include the following security headers:

### A. Content-Security-Policy (CSP) (SEC-052)
```http
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self' https://api.[DOMAIN]; base-uri 'none'; form-action 'self'; frame-ancestors 'none';
```
- **Directives explanation**:
  - `default-src 'none'`: Denies all resource types by default.
  - `script-src 'self'`: Restricts JavaScript execution exclusively to first-party scripts served from `https://admin.[DOMAIN]`. Contains **NO `'unsafe-inline'`** and **NO `'unsafe-eval'`**.
  - `style-src 'self'`: Restricts stylesheets exclusively to first-party CSS files served from `https://admin.[DOMAIN]`. Contains **NO `'unsafe-inline'`**.
  - `font-src 'self'`: Restricts web fonts to self-hosted WOFF2/WOFF files bundled in `/assets/`.
  - `img-src 'self' data:`: Permits self-hosted image assets and data URIs (used for in-memory QR code SVG generation in TOTP setup).
  - `connect-src 'self' https://api.[DOMAIN]`: Limits asynchronous XHR/fetch network requests exclusively to `https://admin.[DOMAIN]` and the backend API origin (`https://api.[DOMAIN]`).
  - `base-uri 'none'`: Prevents `<base>` tag injection and URI redirection attacks.
  - `form-action 'self'`: Restricts form targets to origin.
  - `frame-ancestors 'none'`: Forbids framing in `<frame>`, `<iframe>`, `<embed>`, or `<object>` to prevent clickjacking.

### B. Dist Bundle Verification Against CSP
A static scan of `apps/admin/dist/` verifies that:
1. `index.html` contains zero inline `<script>` blocks (all scripts are external ES modules loaded via `<script type="module" crossorigin src="/assets/index-*.js"></script>`).
2. `index.html` contains zero inline `<style>` tags and zero inline `style="..."` attributes.
3. All font files (`inter-*.woff2`, `jetbrains-mono-*.woff2`) are bundled under `/assets/` and loaded from `'self'`.
4. Dynamic Code Evaluation & Capability Probes:
   - Application code contains zero calls to `eval()`, `new Function()`, or dynamic script injection.
   - Zod v4 includes an internal `allowsEval` capability probe (`node_modules/zod/v4/core/util.js:218-235`) to determine whether JIT schema compilation is permitted (`try { Function(""); return true; } catch { return false; }`). While wrapped in `try/catch`, calling `Function("")` under a strict CSP without `'unsafe-eval'` causes modern browsers to log a CSP violation warning and fire a `securitypolicyviolation` event.
   - To prevent browser CSP console warnings, `apps/admin/src/main.tsx` explicitly executes `z.config({ jitless: true })` at application boot. This sets `globalConfig.jitless = true`, allowing Zod's `allowsEval` probe to immediately return `false` without executing `Function("")`.
   - Automated test `apps/admin/src/tests/security.test.ts` verifies that `main.tsx` sets `jitless: true` and that production bundle assets contain no unconstrained dynamic evaluation.

### C. Search Indexing Protection (SEC-056)
```http
X-Robots-Tag: noindex, nofollow
```
Ensures web crawlers and search indexers do not index any admin route, asset, or metadata. In addition, `index.html` includes:
```html
<meta name="robots" content="noindex, nofollow" />
```

### D. Cache Control
- **`index.html` and SPA fallback routes**:
  ```http
  Cache-Control: no-store
  Pragma: no-cache
  ```
  Prevents browser and proxy disk caching of the HTML entry point, ensuring immediate propagation of deployments, session revocations, and route splitting updates.
- **Fingerprinted static assets (`/assets/*`)**:
  ```http
  Cache-Control: public, max-age=31536000, immutable
  ```
  Vite generates unique content-hashed filenames for all scripts, CSS, and fonts, allowing safe, long-term immutable caching.

### E. Additional Security Headers (SEC-053)
- `X-Content-Type-Options: nosniff`: Prevents MIME-type sniffing.
- `Referrer-Policy: no-referrer`: Omits the `Referer` header completely on all navigations and API requests.
- `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`: Disables all sensitive device APIs.
- `Strict-Transport-Security: max-age=63072000; includeSubDomains`: Enforces TLS across the domain and subdomains.
  > [!NOTE]
  > As recorded in `docs/TASKS.md` line 174, `Strict-Transport-Security` in production currently omits the `preload` directive. Submitting the domain to the HSTS preload list and adding `preload` to the header requires owner approval first before launch.
- `Cross-Origin-Opener-Policy: same-origin`: Isolates the browsing context from cross-origin documents.
- `Cross-Origin-Resource-Policy: same-origin`: Blocks cross-origin reads of static assets.

---

## 2. API CORS and Cookie Requirements

The backend API running at `https://api.[DOMAIN]` interacts with `https://admin.[DOMAIN]` under strict security configurations verified in code:

### A. CORS Configuration (`apps/api/src/middleware/cors.ts:10-26, 45-64`)
- **Allowed Origin**: Exact match with `ADMIN_ORIGIN` (`https://admin.[DOMAIN]`). Wildcards (`*`) or reflecting arbitrary client `Origin` headers are strictly rejected (`origin === adminOrigin`).
- **Credentials**: `Access-Control-Allow-Credentials: true` is enabled strictly for admin requests from `ADMIN_ORIGIN`.
- **Allowed Methods**: `GET, POST, PUT, PATCH, DELETE, OPTIONS`.
- **Allowed Headers**: `Content-Type, Authorization, X-CSRF-Token, X-Request-Id, If-Match`.
- **Exposed Headers**: `ETag, Retry-After`.
- **Preflight Cache**: Max age 600 seconds (`maxAge: 600`).
- **Origin Guard**: `requireAdminOrigin` middleware strictly rejects any mutating request (`POST, PUT, PATCH, DELETE`) whose `Origin` header does not exactly equal `ADMIN_ORIGIN`, responding with HTTP 403 `FORBIDDEN` (`ErrorCodes.FORBIDDEN`).

### B. Session Cookie Security (`apps/api/src/lib/cookie.ts:20-46`, `apps/api/src/config/env.ts:18`)
- **Cookie Name**: In development and test over plain HTTP, the cookie name is `env.SESSION_COOKIE_NAME` (default `'sid'`). In production HTTPS (`env.NODE_ENV === 'production'`), `getSessionCookieName(env)` prepends the `__Host-` prefix per RFC 6265bis, yielding `__Host-sid` (or `__Host-${env.SESSION_COOKIE_NAME}`).
- **Path**: `'/'` (root path, per `cookie.ts:43`). Note: Per RFC 6265bis §4.1.3.1, a cookie prefixed with `__Host-` is ONLY valid if its `Path` attribute is set to `'/'` (root path), the `Secure` flag is enabled, and the `Domain` attribute is omitted. Because `apps/api/src/lib/cookie.ts` sets `path: '/'`, `secure: true`, and omits `domain`, the `__Host-` prefix is strictly compliant with the browser cookie standard.
- **HttpOnly**: `true` (unreadable via JavaScript `document.cookie`).
- **Secure**: `true` in production (`env.NODE_ENV === 'production'`).
- **SameSite**: `'strict'` (never sent on cross-site requests or top-level external links).
- **MaxAge**: Default 8 hours (`8 * 60 * 60 * 1000` ms = 28,800,000 ms) absolute timeout.

---

## 3. Sample Nginx Configuration

```nginx
# /etc/nginx/snippets/admin-security-headers.conf
# NOTE ON NGINX add_header INHERITANCE:
# In Nginx, if a location block defines ANY add_header directive, it completely
# overrides and drops ALL add_header directives from parent blocks (e.g. server).
# Therefore, baseline security headers must be included in EVERY location block.
add_header Content-Security-Policy "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self' https://api.[DOMAIN]; base-uri 'none'; form-action 'self'; frame-ancestors 'none';" always;
add_header X-Robots-Tag "noindex, nofollow" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "no-referrer" always;
add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=(), usb=()" always;
add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
add_header Cross-Origin-Opener-Policy "same-origin" always;
add_header Cross-Origin-Resource-Policy "same-origin" always;

# /etc/nginx/sites-available/admin.[DOMAIN].conf
server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name admin.[DOMAIN];

    ssl_certificate /etc/ssl/certs/admin_[DOMAIN]_bundle.crt;
    ssl_certificate_key /etc/ssl/private/admin_[DOMAIN].key;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;

    root /var/www/admin.[DOMAIN]/dist;
    index index.html;

    # Hashed static assets (immutable cache)
    location /assets/ {
        include /etc/nginx/snippets/admin-security-headers.conf;
        expires 1y;
        add_header Cache-Control "public, max-age=31536000, immutable" always;
        try_files $uri =404;
    }

    # SPA routing fallback & entry point (no-store)
    location / {
        include /etc/nginx/snippets/admin-security-headers.conf;
        add_header Cache-Control "no-store, no-cache, must-revalidate" always;
        try_files $uri $uri/ /index.html;
    }
}
```

---

## 4. Sample Caddy Configuration

```caddy
# /etc/caddy/Caddyfile
admin.[DOMAIN] {
    root * /var/www/admin.[DOMAIN]/dist
    encode zstd gzip

    # Global Security Headers
    header {
        Content-Security-Policy "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self' https://api.[DOMAIN]; base-uri 'none'; form-action 'self'; frame-ancestors 'none';"
        X-Robots-Tag "noindex, nofollow"
        X-Content-Type-Options "nosniff"
        Referrer-Policy "no-referrer"
        Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
        Strict-Transport-Security "max-age=63072000; includeSubDomains"
        Cross-Origin-Opener-Policy "same-origin"
        Cross-Origin-Resource-Policy "same-origin"
    }

    # Caching: default no-store for all paths, overridden to immutable for /assets/*
    header Cache-Control "no-store, no-cache, must-revalidate"
    header /assets/* Cache-Control "public, max-age=31536000, immutable"

    # SPA fallback to index.html
    try_files {path} /index.html
    file_server
}
```
