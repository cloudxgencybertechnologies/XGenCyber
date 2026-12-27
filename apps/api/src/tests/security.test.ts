import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { mockTestEnv } from './testEnv.js';

describe('Milestone M2 — Security Headers & Hardening (SEC-050, SEC-053, SEC-054)', () => {
  const app = createApp({ env: mockTestEnv });

  it('sets required security headers on successful 200 responses', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);

    // HSTS max-age at least 1 year (31536000) and includeSubDomains (SEC-050)
    expect(res.headers['strict-transport-security']).toBe('max-age=31536000; includeSubDomains');

    // X-Content-Type-Options: nosniff (SEC-053)
    expect(res.headers['x-content-type-options']).toBe('nosniff');

    // Referrer-Policy: strict-origin-when-cross-origin (SEC-053)
    expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');

    // Cross-Origin-Opener-Policy: same-origin (SEC-053)
    expect(res.headers['cross-origin-opener-policy']).toBe('same-origin');

    // X-Frame-Options: DENY (consistent with CSP frame-ancestors 'none')
    expect(res.headers['x-frame-options']).toBe('DENY');

    // CSP default-src 'none'; frame-ancestors 'none' (SEC-051 / API hardening)
    expect(res.headers['content-security-policy']).toBe("default-src 'none';frame-ancestors 'none'");

    // Permissions-Policy (SEC-053)
    expect(res.headers['permissions-policy']).toContain('camera=()');
    expect(res.headers['permissions-policy']).toContain('microphone=()');

    // Default Cache-Control: no-store
    expect(res.headers['cache-control']).toBe('no-store');

    // X-Powered-By is removed (SEC-054)
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('retains security headers on 404 Not Found error responses', async () => {
    const res = await request(app).get('/api/v1/non-existent-route-404');
    expect(res.status).toBe(404);

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['strict-transport-security']).toBe('max-age=31536000; includeSubDomains');
    expect(res.headers['content-security-policy']).toBe("default-src 'none';frame-ancestors 'none'");
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('retains security headers on 500 internal server error responses', async () => {
    // Mount a temporary route that throws an unhandled error
    const brokenApp = createApp({
      env: mockTestEnv,
      configureRoutes: (a) => {
        a.get('/api/v1/trigger-error', () => {
          throw new Error('Simulated failure');
        });
      },
    });

    const res = await request(brokenApp).get('/api/v1/trigger-error');
    expect(res.status).toBe(500);

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['strict-transport-security']).toBe('max-age=31536000; includeSubDomains');
    expect(res.headers['content-security-policy']).toBe("default-src 'none';frame-ancestors 'none'");
    expect(res.headers['cache-control']).toBe('no-store');
  });
});
