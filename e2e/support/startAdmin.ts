import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { PORTS } from './constants.js';

const rootDir = process.cwd();
const distDir = path.resolve(rootDir, 'apps/admin/dist');
const docPath = path.resolve(rootDir, 'docs/ADMIN_HOSTING.md');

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
  const fallbackCsp =
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";
  if (!fs.existsSync(docPath)) return fallbackCsp;
  const content = fs.readFileSync(docPath, 'utf8');
  const match = content.match(/### A\. Content-Security-Policy[\s\S]*?```http\s*([\s\S]*?)```/);
  if (!match || !match[1]) return fallbackCsp;
  const lineMatch = match[1].match(/Content-Security-Policy:\s*([^\r\n]+)/);
  const rawCsp = lineMatch && lineMatch[1] ? lineMatch[1].trim() : fallbackCsp;
  return rawCsp.replace('https://api.[DOMAIN]', `http://localhost:${PORTS.API}`);
}

const cspHeader = extractCspFromDoc();

const server = http.createServer((req, res) => {
  const parsedUrl = new URL(req.url ?? '/', `http://localhost:${PORTS.ADMIN}`);
  const pathname = decodeURIComponent(parsedUrl.pathname);

  // 1. Proxy API requests to API server
  if (pathname.startsWith('/api/')) {
    const proxyReq = http.request(
      {
        hostname: '127.0.0.1',
        port: PORTS.API,
        path: req.url,
        method: req.method,
        headers: {
          ...req.headers,
          host: `localhost:${PORTS.API}`,
        },
      },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode || 500, proxyRes.headers);
        proxyRes.pipe(res);
      },
    );

    proxyReq.on('error', (err) => {
      console.error('[e2e-admin-proxy] Proxy error:', err.message);
      res.statusCode = 502;
      res.setHeader('Content-Type', 'text/plain');
      res.end('Bad Gateway');
    });

    req.pipe(proxyReq);
    return;
  }

  // 2. Set security headers on static responses
  res.setHeader('Content-Security-Policy', cspHeader);
  for (const [key, value] of Object.entries(REQUIRED_HEADERS)) {
    res.setHeader(key, value);
  }

  // 3. Resolve static file or SPA fallback
  let filePath = path.join(distDir, pathname);
  let isSpaFallback = false;
  const resolved = path.resolve(filePath);

  if (!resolved.startsWith(distDir)) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
    filePath = path.join(distDir, 'index.html');
    isSpaFallback = true;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
  res.setHeader(
    'Cache-Control',
    filePath.endsWith('index.html') || isSpaFallback
      ? 'no-store, no-cache, must-revalidate'
      : pathname.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'no-cache',
  );

  try {
    const content = fs.readFileSync(filePath);
    res.statusCode = 200;
    res.end(content);
  } catch {
    res.statusCode = 404;
    res.end('Not Found');
  }
});

server.listen(PORTS.ADMIN, '127.0.0.1', () => {
  console.log(`[e2e-admin] Static server with API proxy listening at http://127.0.0.1:${PORTS.ADMIN}`);
});

process.on('SIGINT', () => {
  server.close();
  process.exit(0);
});

process.on('SIGTERM', () => {
  server.close();
  process.exit(0);
});
