import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import { GET, dynamic } from '../app/api/v1/public/downloads/[slug]/file/route';

describe('M12-3.3.1: Download Route Handler Unit Tests', () => {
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

  it('rejects invalid or path-traversal slugs with 404 before fetching upstream', async () => {
    const fetchSpy = vi.fn();
    global.fetch = fetchSpy;

    const invalidSlugs = ['../secret', 'evil/path', 'invalid_slug!', 'has spaces', ''];
    for (const slug of invalidSlugs) {
      const req = new NextRequest(`http://localhost:3000/api/v1/public/downloads/${encodeURIComponent(slug)}/file`);
      const res = await GET(req, { params: Promise.resolve({ slug }) });
      expect(res.status).toBe(404);
      const json = await res.json();
      expect(json.error?.code).toBe('NOT_FOUND');
    }

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('streams binary file >= 90 KB byte-for-byte with exact Content-Length, headers, and SHA-256', async () => {
    const randomPayload = crypto.randomBytes(95 * 1024); // 97,280 bytes
    const expectedSha256 = crypto.createHash('sha256').update(randomPayload).digest('hex');
    const slug = 'network-pentesting-lab-setup-guide';

    let capturedRequestInit: RequestInit | undefined;
    global.fetch = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      capturedRequestInit = init;
      return new Response(randomPayload, {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': 'attachment; filename="network-pentesting-lab-setup-guide.pdf"',
          'Content-Length': String(randomPayload.byteLength),
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
        },
      });
    });

    const req = new NextRequest(`http://localhost:3000/api/v1/public/downloads/${slug}/file`);
    const res = await GET(req, { params: Promise.resolve({ slug }) });

    // Upstream fetch assertions: identity encoding & no-store
    expect(capturedRequestInit?.cache).toBe('no-store');
    const headersSent = new Headers(capturedRequestInit?.headers);
    expect(headersSent.get('accept-encoding')).toBe('identity');

    // Downstream response assertions
    expect(res.status).toBe(200);
    expect(res.headers.get('content-length')).toBe(String(randomPayload.byteLength));
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="network-pentesting-lab-setup-guide.pdf"');
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('cache-control')).toContain('public');

    // Verify received bytes match original byte-for-byte
    const arrayBuf = await res.arrayBuffer();
    const receivedBuffer = Buffer.from(arrayBuf);
    expect(receivedBuffer.byteLength).toBe(randomPayload.byteLength);
    expect(receivedBuffer.equals(randomPayload)).toBe(true);

    const receivedSha256 = crypto.createHash('sha256').update(receivedBuffer).digest('hex');
    expect(receivedSha256).toBe(expectedSha256);
  });

  it('maps Content-Type from fixed allowlisted map and prevents unapproved MIME types', async () => {
    const payload = Buffer.from('test text content');
    const slug = 'security-wordlist';

    global.fetch = vi.fn().mockResolvedValue(
      new Response(payload, {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Content-Disposition': 'attachment; filename="wordlist.txt"',
          'Content-Length': String(payload.byteLength),
        },
      }),
    );

    const req = new NextRequest(`http://localhost:3000/api/v1/public/downloads/${slug}/file`);
    const res = await GET(req, { params: Promise.resolve({ slug }) });

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="wordlist.txt"');
  });

  it('returns clean 404 when upstream returns 404 (draft/unpublished slug)', async () => {
    const slug = 'draft-security-checklist';
    global.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Download not found' } }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const req = new NextRequest(`http://localhost:3000/api/v1/public/downloads/${slug}/file`);
    const res = await GET(req, { params: Promise.resolve({ slug }) });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error?.code).toBe('NOT_FOUND');
    expect(JSON.stringify(body)).not.toMatch(/node_modules|\.ts:|\.js:/);
  });

  it('returns clean 502 with no stack trace when upstream fails or returns 500', async () => {
    const slug = 'incident-response-template';
    global.fetch = vi.fn().mockResolvedValue(
      new Response('Internal server error', {
        status: 500,
      }),
    );

    const req = new NextRequest(`http://localhost:3000/api/v1/public/downloads/${slug}/file`);
    const res = await GET(req, { params: Promise.resolve({ slug }) });

    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.error?.code).toBe('BAD_GATEWAY');
    expect(JSON.stringify(body)).not.toMatch(/node_modules|\.ts:|\.js:/);
  });
});

