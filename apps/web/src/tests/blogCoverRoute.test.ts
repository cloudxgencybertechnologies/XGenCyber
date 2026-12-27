import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import { GET, dynamic } from '../app/api/v1/public/blog/[slug]/cover/route';

describe('M12-4: Blog Cover Route Handler Unit Tests', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('exports force-dynamic route configuration', () => {
    expect(dynamic).toBe('force-dynamic');
  });

  it('rejects invalid or traversal slugs with 404 before fetching upstream', async () => {
    const fetchSpy = vi.fn();
    global.fetch = fetchSpy;

    const invalidSlugs = ['../secret', 'evil/path', 'invalid_slug!', 'has spaces', ''];
    for (const slug of invalidSlugs) {
      const req = new NextRequest(`http://localhost:3000/api/v1/public/blog/${encodeURIComponent(slug)}/cover`);
      const res = await GET(req, { params: Promise.resolve({ slug }) });
      expect(res.status).toBe(404);
      const json = await res.json();
      expect(json.error?.code).toBe('NOT_FOUND');
    }

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('proxies cover image byte-for-byte with exact Content-Length, headers, and SHA-256', async () => {
    const pngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ]);
    const expectedSha256 = crypto.createHash('sha256').update(pngBytes).digest('hex');
    const slug = 'zero-trust-architecture-guide';

    let capturedRequestInit: RequestInit | undefined;
    global.fetch = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      capturedRequestInit = init;
      return new Response(pngBytes, {
        status: 200,
        headers: {
          'Content-Type': 'image/png',
          'Content-Length': String(pngBytes.byteLength),
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
        },
      });
    });

    const req = new NextRequest(`http://localhost:3000/api/v1/public/blog/${slug}/cover`);
    const res = await GET(req, { params: Promise.resolve({ slug }) });

    expect(capturedRequestInit?.cache).toBe('no-store');
    const headersSent = new Headers(capturedRequestInit?.headers);
    expect(headersSent.get('accept-encoding')).toBe('identity');

    expect(res.status).toBe(200);
    expect(res.headers.get('content-length')).toBe(String(pngBytes.byteLength));
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('cache-control')).toContain('public');

    const arrayBuf = await res.arrayBuffer();
    const receivedBuffer = Buffer.from(arrayBuf);
    expect(receivedBuffer.byteLength).toBe(pngBytes.byteLength);
    expect(receivedBuffer.equals(pngBytes)).toBe(true);

    const receivedSha256 = crypto.createHash('sha256').update(receivedBuffer).digest('hex');
    expect(receivedSha256).toBe(expectedSha256);
  });

  it('handles upstream 404 and 500 errors gracefully with clean JSON', async () => {
    global.fetch = vi.fn().mockResolvedValue(new Response('Not Found', { status: 404 }));

    const req404 = new NextRequest('http://localhost:3000/api/v1/public/blog/unknown-post/cover');
    const res404 = await GET(req404, { params: Promise.resolve({ slug: 'unknown-post' }) });
    expect(res404.status).toBe(404);
    const json404 = await res404.json();
    expect(json404.error.code).toBe('NOT_FOUND');

    global.fetch = vi.fn().mockResolvedValue(new Response('Server Error', { status: 500 }));
    const req500 = new NextRequest('http://localhost:3000/api/v1/public/blog/error-post/cover');
    const res500 = await GET(req500, { params: Promise.resolve({ slug: 'error-post' }) });
    expect(res500.status).toBe(502);
    const json500 = await res500.json();
    expect(json500.error.code).toBe('BAD_GATEWAY');
  });
});

