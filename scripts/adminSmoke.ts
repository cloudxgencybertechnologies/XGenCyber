import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const DIST_DIR = path.resolve(process.cwd(), 'apps/admin/dist');
const ASSETS_DIR = path.resolve(DIST_DIR, 'assets');
const DOC_PATH = path.resolve(process.cwd(), 'docs/ADMIN_HOSTING.md');

const FORBIDDEN_SECRETS = [
  'SESSION_SECRET', 'MFA_ENCRYPTION_KEY', 'THROTTLE_SALT', 'IP_HASH_SALT',
  'REVALIDATE_SECRET', 'TURNSTILE_SECRET_KEY', 'EMAIL_PROVIDER_API_KEY', 'MONGODB_URI',
  'sk_', 'Bearer ',
];

const ALLOWED_VITE_ENV_VARS = new Set(['VITE_API_URL', 'VITE_PUBLIC_SITE_URL']);

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
};

const REQUIRED_HEADERS: Record<string, string> = {
  'x-robots-tag': 'noindex, nofollow',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'strict-transport-security': 'max-age=63072000; includeSubDomains',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
};

function extractCspFromDoc(): string {
  if (!fs.existsSync(DOC_PATH)) throw new Error(`Doc not found: ${DOC_PATH}`);
  const match = fs.readFileSync(DOC_PATH, 'utf8').match(/### A\. Content-Security-Policy[\s\S]*?```http\s*([\s\S]*?)```/);
  if (!match) throw new Error('Section 1A missing in docs/ADMIN_HOSTING.md');
  const lineMatch = match[1].match(/Content-Security-Policy:\s*([^\r\n]+)/);
  if (!lineMatch) throw new Error('CSP header missing in Section 1A of docs/ADMIN_HOSTING.md');
  return lineMatch[1].trim();
}

function verifyBundleSecrets(): void {
  console.log('[admin-smoke] 1/4 Verifying bundle secrets and env tokens...');
  if (!fs.existsSync(ASSETS_DIR)) throw new Error(`Missing ${ASSETS_DIR}. Run build first.`);
  const jsFiles = fs.readdirSync(ASSETS_DIR).filter((f) => f.endsWith('.js'));
  if (jsFiles.length === 0) throw new Error(`No JS bundles found in ${ASSETS_DIR}`);

  for (const file of jsFiles) {
    const content = fs.readFileSync(path.join(ASSETS_DIR, file), 'utf8');
    for (const secret of FORBIDDEN_SECRETS) {
      if (content.includes(secret)) throw new Error(`Forbidden secret "${secret}" in ${file}`);
    }
    const viteMatches = content.match(/VITE_[A-Za-z0-9_]+/g) || [];
    for (const match of viteMatches) {
      if (!ALLOWED_VITE_ENV_VARS.has(match)) throw new Error(`Unapproved VITE_ var "${match}" in ${file}`);
    }
  }
  console.log(`  ✓ Clean bundle: ${jsFiles.length} JS assets scanned, 0 secrets found.`);
}

function createStaticServer(cspHeader: string): http.Server {
  return http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
    res.setHeader('Content-Security-Policy', cspHeader);
    for (const [k, v] of Object.entries(REQUIRED_HEADERS)) res.setHeader(k, v);

    let filePath = path.join(DIST_DIR, pathname);
    let isSpaFallback = false;
    const resolved = path.resolve(filePath);
    if (!resolved.startsWith(DIST_DIR)) { res.statusCode = 403; res.end('Forbidden'); return; }
    if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
      filePath = path.join(DIST_DIR, 'index.html');
      isSpaFallback = true;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    res.setHeader('Cache-Control', (filePath.endsWith('index.html') || isSpaFallback)
      ? 'no-store, no-cache, must-revalidate'
      : (pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'));

    try {
      res.statusCode = 200;
      res.end(fs.readFileSync(filePath));
    } catch {
      res.statusCode = 404;
      res.end('Not Found');
    }
  });
}

async function request(url: string): Promise<{ statusCode: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve({ statusCode: res.statusCode ?? 0, headers: res.headers, body }));
      res.on('error', reject);
    });
  });
}

function assertHtmlSafeguards(html: string): void {
  if (!html.includes('<meta name="robots" content="noindex, nofollow"')) throw new Error('Missing robots meta');
  if (html.includes('<style')) throw new Error('Found inline <style> block');
  if (/\sstyle=["'][^"']*["']/i.test(html)) throw new Error('Found inline style attribute');
  const scripts = html.match(/<script\b[^>]*>([\s\S]*?)<\/script>/gi) || [];
  for (const s of scripts) {
    if (!/\ssrc=["'][^"']+["']/.test(s)) throw new Error(`Inline script without src: ${s}`);
    if (s.replace(/<script\b[^>]*>|<\/script>/gi, '').trim().length > 0) throw new Error(`Inline script code: ${s}`);
  }
}

async function runSmoke(): Promise<void> {
  console.log('[admin-smoke] Starting Admin Built-App Smoke Test (SEC-052, SEC-056)');
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) throw new Error(`Build missing at ${DIST_DIR}`);

  const docCsp = extractCspFromDoc();
  console.log(`[admin-smoke] Loaded CSP from docs/ADMIN_HOSTING.md Section 1A:\n  "${docCsp}"`);
  verifyBundleSecrets();

  const server = createStaticServer(docCsp);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Failed to bind server address');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    console.log('[admin-smoke] 2/4 Verifying index.html Section 1 headers & safeguards...');
    const rootRes = await request(`${baseUrl}/`);
    if (rootRes.statusCode !== 200) throw new Error(`Expected 200 for /, got ${rootRes.statusCode}`);

    const csp = rootRes.headers['content-security-policy'] || '';
    if (csp !== docCsp) throw new Error(`CSP mismatch: got "${csp}", expected "${docCsp}"`);
    if (!csp.includes("default-src 'none'")) throw new Error(`CSP missing default-src 'none': "${csp}"`);
    if (!csp.includes("script-src 'self'")) throw new Error(`CSP missing script-src 'self': "${csp}"`);
    if (csp.includes("'unsafe-inline'")) throw new Error(`CSP violates SEC-052: contains 'unsafe-inline'`);
    if (csp.includes("'unsafe-eval'")) throw new Error(`CSP violates SEC-052: contains 'unsafe-eval'`);
    if (!csp.includes("frame-ancestors 'none'")) throw new Error(`CSP missing frame-ancestors 'none': "${csp}"`);

    for (const [header, expected] of Object.entries(REQUIRED_HEADERS)) {
      const actual = rootRes.headers[header] || '';
      if (actual !== expected) throw new Error(`Header "${header}" mismatch: got "${actual}", expected "${expected}"`);
    }
    if (!rootRes.headers['cache-control']?.includes('no-store')) throw new Error('Missing no-store on index.html');
    if (rootRes.headers['strict-transport-security']?.includes('preload')) throw new Error('HSTS includes unapproved preload');
    assertHtmlSafeguards(rootRes.body);
    console.log('  ✓ index.html Section 1 response headers and HTML safeguards validated.');

    console.log('[admin-smoke] 3/4 Verifying EVERY file under apps/admin/dist/assets...');
    const assetFiles = fs.readdirSync(ASSETS_DIR);
    if (assetFiles.length === 0) throw new Error(`No asset files found in ${ASSETS_DIR}`);

    const typeConfig: Record<string, { type: string; mime: string }> = {
      '.js': { type: 'js', mime: 'javascript' },
      '.css': { type: 'css', mime: 'text/css' },
      '.woff': { type: 'woff', mime: 'font/woff' },
      '.woff2': { type: 'woff2', mime: 'font/woff2' },
    };
    const counts: Record<string, number> = { js: 0, css: 0, woff: 0, woff2: 0, other: 0 };

    for (const file of assetFiles) {
      const assetRes = await request(`${baseUrl}/assets/${file}`);
      if (assetRes.statusCode !== 200) throw new Error(`Asset ${file} returned HTTP ${assetRes.statusCode}`);
      const ext = path.extname(file).toLowerCase();
      const cfg = typeConfig[ext];
      const contentType = assetRes.headers['content-type'] || '';
      if (cfg) {
        if (!contentType.includes(cfg.mime)) throw new Error(`Expected ${cfg.mime} for ${file}, got "${contentType}"`);
        counts[cfg.type]++;
      } else {
        counts.other++;
      }
      const cc = assetRes.headers['cache-control'] || '';
      if (!cc.includes('immutable') || !cc.includes('max-age')) throw new Error(`Expected immutable caching for ${file}`);
    }
    if (counts.js === 0 || counts.css === 0 || counts.woff === 0 || counts.woff2 === 0) {
      throw new Error(`Missing expected asset types: ${JSON.stringify(counts)}`);
    }
    console.log(`  ✓ Enumerated and verified ${assetFiles.length} assets: ${counts.js} JS, ${counts.css} CSS, ${counts.woff} WOFF, ${counts.woff2} WOFF2, ${counts.other} other.`);

    console.log('[admin-smoke] 4/4 Verifying SPA deep link fallback (/services)...');
    const deepRes = await request(`${baseUrl}/services`);
    if (deepRes.statusCode !== 200) throw new Error(`Deep link returned ${deepRes.statusCode}`);
    if (!deepRes.headers['cache-control']?.includes('no-store')) throw new Error('SPA fallback missing no-store');
    if (!deepRes.body.includes('<div id="root"></div>')) throw new Error('Deep link fallback missing index.html body');
    console.log('  ✓ Deep link /services successfully routed to index.html with no-store.');

    console.log('\n[admin-smoke] ALL SMOKE ASSERTIONS PASSED (SEC-052, SEC-056).');
  } finally {
    server.close();
  }
}

runSmoke().catch((err) => {
  console.error('[admin-smoke] FAILED:', err instanceof Error ? err.message : err);
  process.exit(1);
});
