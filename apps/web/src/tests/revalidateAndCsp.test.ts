import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { buildCsp } from '../lib/csp';
import { proxy } from '../proxy';
import { safeJsonLd } from '../lib/safeJsonLd';
import { webEnv } from '../config/env';

// Mock next/cache before importing the route
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

import { POST } from '../app/api/revalidate/route';
import { revalidatePath, revalidateTag } from 'next/cache';

const TEST_SECRET = 'test-revalidate-secret-at-least-32-chars-long';

function makeSignature(secret: string, timestamp: string | number, body: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${body}`)
    .digest('hex');
}

describe('Item E: CSP and Security Headers', () => {
  it('buildCsp produces strict production CSP without unsafe-eval or unsafe-inline', () => {
    const nonce = 'testNonce12345678==';
    const policy = buildCsp({
      nonce,
      isDev: false,
      apiOrigin: 'http://localhost:5000/api/v1',
    });

    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain(`script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`);
    expect(policy).not.toContain('unsafe-eval');
    expect(policy).not.toContain('unsafe-inline');
    expect(policy).toContain(`style-src 'self' 'nonce-${nonce}'`);
    expect(policy).toContain("img-src 'self' data:");
    expect(policy).toContain("font-src 'self'");
    expect(policy).toContain("connect-src 'self' http://localhost:5000");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("object-src 'none'");
    expect(policy).toContain("base-uri 'self'");
    expect(policy).toContain("form-action 'self'");
  });

  it('buildCsp adds unsafe-eval in development mode only', () => {
    const nonce = 'testNonce12345678==';
    const devPolicy = buildCsp({
      nonce,
      isDev: true,
      apiOrigin: 'http://localhost:5000',
    });
    expect(devPolicy).toContain(`script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'unsafe-eval'`);
    expect(devPolicy).not.toContain('unsafe-inline');
  });

  it('runs proxy on a real NextRequest and asserts returned response has no x-nonce while forwarded request headers carry it', () => {
    const req = new NextRequest('http://localhost:3000/');
    const res = proxy(req);

    // Response headers
    expect(res.headers.get('Content-Security-Policy')).toBeTruthy();
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(res.headers.get('Cross-Origin-Opener-Policy')).toBe('same-origin');
    expect(res.headers.get('Permissions-Policy')).toBe(
      'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()'
    );

    // Returned response MUST NOT have x-nonce
    expect(res.headers.get('x-nonce')).toBeNull();

    // CSP in response contains the generated nonce
    const csp = res.headers.get('Content-Security-Policy') || '';
    const nonceMatch = csp.match(/'nonce-([^']+)'/);
    expect(nonceMatch).not.toBeNull();
    const nonce = nonceMatch?.[1] ?? '';
    // Nonce must decode to 16 bytes
    const buf = Buffer.from(nonce, 'base64');
    expect(buf.length).toBe(16);

    // Forwarded request headers (Next.js documented mechanism: internal x-middleware-request-* headers) carry x-nonce
    expect(res.headers.get('x-middleware-request-x-nonce')).toBe(nonce);
    expect(res.headers.get('x-middleware-override-headers')?.split(',')).toContain('x-nonce');
  });

  it('proxy sets HSTS without preload when NODE_ENV is production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    try {
      const req = new NextRequest('http://localhost:3000/');
      const res = proxy(req);
      expect(res.headers.get('Strict-Transport-Security')).toBe(
        'max-age=63072000; includeSubDomains'
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('proxy refuses to build CSP and throws when API URL is wrong or missing instead of emitting localhost origin', () => {
    const originalApiUrl = webEnv.NEXT_PUBLIC_API_URL;
    try {
      (webEnv as { NEXT_PUBLIC_API_URL: string }).NEXT_PUBLIC_API_URL = 'invalid-url';
      const req = new NextRequest('http://localhost:3000/');
      expect(() => proxy(req)).toThrow();

      (webEnv as { NEXT_PUBLIC_API_URL: string }).NEXT_PUBLIC_API_URL = '';
      expect(() => proxy(req)).toThrow();
    } finally {
      (webEnv as { NEXT_PUBLIC_API_URL: string }).NEXT_PUBLIC_API_URL = originalApiUrl;
    }
  });

  it('proxy sets CSP connect-src to contain exactly the configured API origin', () => {
    const originalApiUrl = webEnv.NEXT_PUBLIC_API_URL;
    try {
      (webEnv as { NEXT_PUBLIC_API_URL: string }).NEXT_PUBLIC_API_URL = 'https://custom-api.example.com';
      const req = new NextRequest('http://localhost:3000/');
      const res = proxy(req);
      const csp = res.headers.get('Content-Security-Policy') || '';
      expect(csp).toContain("connect-src 'self' https://custom-api.example.com");
      expect(csp).not.toContain('localhost:5000');
    } finally {
      (webEnv as { NEXT_PUBLIC_API_URL: string }).NEXT_PUBLIC_API_URL = originalApiUrl;
    }
  });
});

describe('Item E: safeJsonLd', () => {
  it('escapes <, >, &, U+2028 and U+2029 and prevents script breakout', () => {
    const malicious = {
      tag: '</script><img src=x onerror=alert(1)>',
      entity: 'A & B',
      unicodeLine: 'Line\u2028Break',
      unicodePara: 'Para\u2029Break',
    };

    const serialized = safeJsonLd(malicious);

    expect(serialized).not.toContain('</script>');
    expect(serialized).not.toContain('<img');
    expect(serialized).toContain('\\u003c/script\\u003e');
    expect(serialized).toContain('\\u003cimg');
    expect(serialized).toContain('\\u0026');
    expect(serialized).toContain('\\u2028');
    expect(serialized).toContain('\\u2029');

    // Parsed result equals input
    const parsed = JSON.parse(serialized);
    expect(parsed).toEqual(malicious);
  });
});

describe('Item E: Revalidation Endpoint (POST /api/revalidate)', () => {
  const origSecret = process.env.REVALIDATE_SECRET;
  const origWebSecret = webEnv.REVALIDATE_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.REVALIDATE_SECRET = TEST_SECRET;
    (webEnv as { REVALIDATE_SECRET: string }).REVALIDATE_SECRET = TEST_SECRET;
  });

  afterEach(() => {
    process.env.REVALIDATE_SECRET = origSecret;
    (webEnv as { REVALIDATE_SECRET: string }).REVALIDATE_SECRET = origWebSecret;
  });

  async function callRoute(options: {
    body?: string;
    signature?: string | null;
    timestamp?: string | null;
  }) {
    const headers: Record<string, string> = {
      'content-type': 'application/json',
    };
    if (options.signature !== null && options.signature !== undefined) {
      headers['x-signature'] = options.signature;
    }
    if (options.timestamp !== null && options.timestamp !== undefined) {
      headers['x-timestamp'] = options.timestamp;
    }

    const req = new Request('http://localhost:3000/api/revalidate', {
      method: 'POST',
      headers,
      body: options.body ?? JSON.stringify({ paths: ['/'] }),
    });

    const res = await POST(req);
    const text = await res.text();
    let json: unknown = null;
    try {
      json = JSON.parse(text);
    } catch {
      // ignore
    }
    return { status: res.status, headers: res.headers, body: json, text };
  }

  it('succeeds with valid HMAC and paths, revalidates paths and mapped tags', async () => {
    const now = Math.floor(Date.now() / 1000).toString();
    const body = JSON.stringify({ paths: ['/', '/services', '/services/pentesting'] });
    const sig = makeSignature(TEST_SECRET, now, body);

    const res = await callRoute({ body, signature: sig, timestamp: now });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { revalidated: true } });

    expect(revalidatePath).toHaveBeenCalledWith('/');
    expect(revalidatePath).toHaveBeenCalledWith('/services');
    expect(revalidatePath).toHaveBeenCalledWith('/services/pentesting');

    // Tags mapped
    expect(revalidateTag).toHaveBeenCalledWith('public-settings', 'max');
    expect(revalidateTag).toHaveBeenCalledWith('public-services', 'max');
    expect(revalidateTag).toHaveBeenCalledWith('public-groups', 'max');
    expect(revalidateTag).toHaveBeenCalledWith('public-faqs', 'max');
  });

  it('rejects missing x-signature with identical 401 body', async () => {
    const now = Math.floor(Date.now() / 1000).toString();
    const res = await callRoute({ timestamp: now });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { code: 'UNAUTHENTICATED', message: 'Unauthorized' } });
  });

  it('rejects missing x-timestamp with identical 401 body', async () => {
    const res = await callRoute({ signature: 'a'.repeat(64) });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { code: 'UNAUTHENTICATED', message: 'Unauthorized' } });
  });

  it('rejects non-numeric timestamp with 401', async () => {
    const res = await callRoute({ signature: 'a'.repeat(64), timestamp: 'not-a-number' });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { code: 'UNAUTHENTICATED', message: 'Unauthorized' } });
  });

  it('rejects timestamp with more than 12 digits with 401', async () => {
    const res = await callRoute({ signature: 'a'.repeat(64), timestamp: '1234567890123' });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { code: 'UNAUTHENTICATED', message: 'Unauthorized' } });
  });

  it('rejects stale timestamp (>300s in the past) with 401', async () => {
    const past = (Math.floor(Date.now() / 1000) - 305).toString();
    const body = JSON.stringify({ paths: ['/'] });
    const sig = makeSignature(TEST_SECRET, past, body);
    const res = await callRoute({ body, signature: sig, timestamp: past });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { code: 'UNAUTHENTICATED', message: 'Unauthorized' } });
  });

  it('rejects future timestamp (>60s in the future) with 401', async () => {
    const future = (Math.floor(Date.now() / 1000) + 65).toString();
    const body = JSON.stringify({ paths: ['/'] });
    const sig = makeSignature(TEST_SECRET, future, body);
    const res = await callRoute({ body, signature: sig, timestamp: future });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { code: 'UNAUTHENTICATED', message: 'Unauthorized' } });
  });

  it('rejects oversized body (>4096 bytes) with 413 before verifying signature', async () => {
    const now = Math.floor(Date.now() / 1000).toString();
    const body = 'x'.repeat(4097);
    const res = await callRoute({ body, signature: 'invalid-signature', timestamp: now });
    expect(res.status).toBe(413);
  });

  it('rejects non-hex signature with 401', async () => {
    const now = Math.floor(Date.now() / 1000).toString();
    const body = JSON.stringify({ paths: ['/'] });
    const res = await callRoute({ body, signature: 'z'.repeat(64), timestamp: now });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { code: 'UNAUTHENTICATED', message: 'Unauthorized' } });
  });

  it('rejects odd-length hex signature with 401', async () => {
    const now = Math.floor(Date.now() / 1000).toString();
    const body = JSON.stringify({ paths: ['/'] });
    const res = await callRoute({ body, signature: 'a'.repeat(63), timestamp: now });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { code: 'UNAUTHENTICATED', message: 'Unauthorized' } });
  });

  it('rejects uppercase hex signature with 401', async () => {
    const now = Math.floor(Date.now() / 1000).toString();
    const body = JSON.stringify({ paths: ['/'] });
    const validSig = makeSignature(TEST_SECRET, now, body);
    const upperSig = validSig.toUpperCase();
    const res = await callRoute({ body, signature: upperSig, timestamp: now });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { code: 'UNAUTHENTICATED', message: 'Unauthorized' } });
  });

  it('rejects wrong secret with 401', async () => {
    const now = Math.floor(Date.now() / 1000).toString();
    const body = JSON.stringify({ paths: ['/'] });
    const sig = makeSignature('wrong-secret-that-does-not-match-at-all', now, body);
    const res = await callRoute({ body, signature: sig, timestamp: now });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { code: 'UNAUTHENTICATED', message: 'Unauthorized' } });
  });

  it('rejects with identical 401 body when webEnv.REVALIDATE_SECRET is missing', async () => {
    const originalSecret = webEnv.REVALIDATE_SECRET;
    try {
      (webEnv as { REVALIDATE_SECRET: string }).REVALIDATE_SECRET = '';
      const now = Math.floor(Date.now() / 1000).toString();
      const body = JSON.stringify({ paths: ['/'] });
      const sig = makeSignature(TEST_SECRET, now, body);
      const res = await callRoute({ body, signature: sig, timestamp: now });
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: { code: 'UNAUTHENTICATED', message: 'Unauthorized' } });
    } finally {
      (webEnv as { REVALIDATE_SECRET: string }).REVALIDATE_SECRET = originalSecret;
    }
  });

  it('ensures revalidate route contains no dead "if (!secret)" branch (webEnv guarantees it)', () => {
    const routePath = path.resolve(__dirname, '../app/api/revalidate/route.ts');
    const content = fs.readFileSync(routePath, 'utf8');
    expect(content).not.toMatch(/if\s*\(!secret\)/);
  });

  it('rejects tampered body with valid old signature with 401', async () => {
    const now = Math.floor(Date.now() / 1000).toString();
    const originalBody = JSON.stringify({ paths: ['/'] });
    const sig = makeSignature(TEST_SECRET, now, originalBody);
    const tamperedBody = JSON.stringify({ paths: ['/services'] });
    const res = await callRoute({ body: tamperedBody, signature: sig, timestamp: now });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { code: 'UNAUTHENTICATED', message: 'Unauthorized' } });
  });

  it('collapses duplicate paths', async () => {
    const now = Math.floor(Date.now() / 1000).toString();
    const body = JSON.stringify({ paths: ['/', '/', '/company', '/company'] });
    const sig = makeSignature(TEST_SECRET, now, body);
    const res = await callRoute({ body, signature: sig, timestamp: now });
    expect(res.status).toBe(200);
    expect(revalidatePath).toHaveBeenCalledTimes(2);
    expect(revalidatePath).toHaveBeenCalledWith('/');
    expect(revalidatePath).toHaveBeenCalledWith('/company');
  });

  it('rejects invalid JSON with 400', async () => {
    const now = Math.floor(Date.now() / 1000).toString();
    const body = '{ invalid-json ';
    const sig = makeSignature(TEST_SECRET, now, body);
    const res = await callRoute({ body, signature: sig, timestamp: now });
    expect(res.status).toBe(400);
  });

  it('rejects extra JSON keys with 400', async () => {
    const now = Math.floor(Date.now() / 1000).toString();
    const body = JSON.stringify({ paths: ['/'], unexpectedKey: 'malicious' });
    const sig = makeSignature(TEST_SECRET, now, body);
    const res = await callRoute({ body, signature: sig, timestamp: now });
    expect(res.status).toBe(400);
  });

  it('rejects 11 paths (> 10 limit) with 400', async () => {
    const now = Math.floor(Date.now() / 1000).toString();
    const paths = Array.from({ length: 11 }, (_, i) => `/services/slug-${i}`);
    const body = JSON.stringify({ paths });
    const sig = makeSignature(TEST_SECRET, now, body);
    const res = await callRoute({ body, signature: sig, timestamp: now });
    expect(res.status).toBe(400);
  });

  it.each([
    '/services/',
    '/services//x',
    '/services/A',
    '/admin',
    '/services/../admin',
    '//evil.com',
    'https://evil.com',
    '/services/a%2Fb',
  ])('rejects invalid path vector "%s" with 400 and calls nothing', async (invalidPath) => {
    const now = Math.floor(Date.now() / 1000).toString();
    const body = JSON.stringify({ paths: [invalidPath] });
    const sig = makeSignature(TEST_SECRET, now, body);
    const res = await callRoute({ body, signature: sig, timestamp: now });
    expect(res.status).toBe(400);
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('proves no revalidate function is called when ANY path is invalid', async () => {
    const now = Math.floor(Date.now() / 1000).toString();
    const body = JSON.stringify({ paths: ['/', '/admin'] });
    const sig = makeSignature(TEST_SECRET, now, body);
    const res = await callRoute({ body, signature: sig, timestamp: now });
    expect(res.status).toBe(400);
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('scans route.ts and fails if literal error code strings appear instead of ErrorCodes constants', () => {
    const routePath = path.resolve(__dirname, '../app/api/revalidate/route.ts');
    const content = fs.readFileSync(routePath, 'utf8');
    const forbiddenLiterals = [
      "'UNAUTHENTICATED'",
      "'VALIDATION_ERROR'",
      "'PAYLOAD_TOO_LARGE'",
      '"UNAUTHENTICATED"',
      '"VALIDATION_ERROR"',
      '"PAYLOAD_TOO_LARGE"',
    ];
    for (const literal of forbiddenLiterals) {
      expect(content).not.toContain(literal);
    }
  });
});
