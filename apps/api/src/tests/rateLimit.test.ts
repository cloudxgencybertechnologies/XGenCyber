import { describe, it, expect } from 'vitest';
import request from 'supertest';
import express from 'express';
import { createRateLimiter } from '../middleware/rateLimiter.js';
import { createApp } from '../app.js';
import { mockTestEnv } from './testEnv.js';

describe('Milestone M2 — Rate Limiting & Trust Proxy (SEC-041)', () => {
  it('triggers 429 Too Many Requests when rate limit threshold is exceeded', async () => {
    const testApp = express();
    testApp.use(createRateLimiter({ windowMs: 60 * 1000, limit: 3 }));
    testApp.get('/test-limit', (_req, res) => {
      res.json({ ok: true });
    });

    // Requests 1, 2, 3 succeed
    for (let i = 0; i < 3; i++) {
      const res = await request(testApp).get('/test-limit');
      expect(res.status).toBe(200);
      expect(res.headers['ratelimit-remaining']).toBeDefined();
    }

    // Request 4 is blocked
    const blockedRes = await request(testApp).get('/test-limit');
    expect(blockedRes.status).toBe(429);
    expect(blockedRes.body.error.code).toBe('RATE_LIMITED');
    expect(blockedRes.body.error.message).toContain('Too many requests');
  });

  it('spoofed X-Forwarded-For does NOT change req.ip when TRUST_PROXY_HOPS=0', async () => {
    let capturedIp = '';
    const app = createApp({
      env: { ...mockTestEnv, TRUST_PROXY_HOPS: 0 },
      configureRoutes: (a) => {
        a.get('/api/v1/test-ip', (req, res) => {
          capturedIp = req.ip || '';
          res.json({ ip: capturedIp });
        });
      },
    });

    const spoofedIp = '203.0.113.195';
    await request(app)
      .get('/api/v1/test-ip')
      .set('X-Forwarded-For', spoofedIp);

    // When trust proxy is false/0, Express ignores X-Forwarded-For and reports socket remote address (127.0.0.1 / ::1 / ::ffff:127.0.0.1)
    expect(capturedIp).not.toBe(spoofedIp);
    expect(capturedIp).toMatch(/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/);
  });

  it('when TRUST_PROXY_HOPS=1, req.ip comes from proxy-appended X-Forwarded-For and client-supplied extra leading entry is not trusted', async () => {
    let capturedIp = '';
    const app = createApp({
      env: { ...mockTestEnv, TRUST_PROXY_HOPS: 1 },
      configureRoutes: (a) => {
        a.get('/api/v1/test-ip-hops', (req, res) => {
          capturedIp = req.ip || '';
          res.json({ ip: capturedIp });
        });
      },
    });

    const spoofedLeadingIp = '198.51.100.1';
    const proxyAppendedIp = '203.0.113.50';
    await request(app)
      .get('/api/v1/test-ip-hops')
      .set('X-Forwarded-For', `${spoofedLeadingIp}, ${proxyAppendedIp}`);

    expect(capturedIp).toBe(proxyAppendedIp);
    expect(capturedIp).not.toBe(spoofedLeadingIp);
  });
});
