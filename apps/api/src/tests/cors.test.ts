import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { mockTestEnv } from './testEnv.js';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';

describe('Milestone M2 — Per-Route CORS Policies & Origin Checks (SEC-055)', () => {
  let dbHandle: TestDatabaseHandle;
  const app = createApp({ env: mockTestEnv });

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
  });

  afterAll(async () => {
    await dbHandle?.dropAndClose();
  });

  describe('/admin/* Route CORS Policy (ADMIN_ORIGIN only with credentials)', () => {
    it('allows ADMIN_ORIGIN with credentials on /api/v1/admin/*', async () => {
      const res = await request(app)
        .get('/api/v1/admin/ping')
        .set('Origin', mockTestEnv.ADMIN_ORIGIN);

      expect([200, 401]).toContain(res.status);
      expect(res.headers['access-control-allow-origin']).toBe(mockTestEnv.ADMIN_ORIGIN);
      expect(res.headers['access-control-allow-credentials']).toBe('true');
      expect(res.headers['vary']).toContain('Origin');
    });

    it('responds to preflight OPTIONS on /api/v1/admin/* with allowed methods, headers, and credentials', async () => {
      const res = await request(app)
        .options('/api/v1/admin/ping')
        .set('Origin', mockTestEnv.ADMIN_ORIGIN)
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'Content-Type,X-CSRF-Token,X-Request-Id');

      expect(res.status).toBe(204);
      expect(res.headers['access-control-allow-origin']).toBe(mockTestEnv.ADMIN_ORIGIN);
      expect(res.headers['access-control-allow-credentials']).toBe('true');
      expect(res.headers['access-control-allow-methods']).toContain('POST');
      expect(res.headers['access-control-allow-headers']).toContain('X-CSRF-Token');
      expect(res.headers['vary']).toContain('Origin');
    });

    it('preflight OPTIONS on /api/v1/admin/* allows If-Match in Access-Control-Allow-Headers (D1)', async () => {
      const res = await request(app)
        .options('/api/v1/admin/services/64f1a2b3c4d5e6f7a8b9c0d1')
        .set('Origin', mockTestEnv.ADMIN_ORIGIN)
        .set('Access-Control-Request-Method', 'PATCH')
        .set('Access-Control-Request-Headers', 'Content-Type,X-CSRF-Token,If-Match');

      expect(res.status).toBe(204);
      expect(res.headers['access-control-allow-origin']).toBe(mockTestEnv.ADMIN_ORIGIN);
      expect(res.headers['access-control-allow-credentials']).toBe('true');
      expect(res.headers['access-control-allow-headers']).toContain('If-Match');
    });

    it('a real GET/PATCH response from an allowed Origin exposes ETag and Retry-After via Access-Control-Expose-Headers (D1)', async () => {
      const res = await request(app)
        .get('/api/v1/admin/ping')
        .set('Origin', mockTestEnv.ADMIN_ORIGIN);

      expect(res.headers['access-control-allow-origin']).toBe(mockTestEnv.ADMIN_ORIGIN);
      expect(res.headers['access-control-expose-headers']).toBeDefined();
      expect(res.headers['access-control-expose-headers']).toContain('ETag');
      expect(res.headers['access-control-expose-headers']).toContain('Retry-After');
    });

    it('a mismatched Origin on /api/v1/admin/* gets no CORS headers (D1)', async () => {
      const res = await request(app)
        .get('/api/v1/admin/ping')
        .set('Origin', 'https://foreign-origin.com');

      expect(res.headers['access-control-allow-origin']).toBeUndefined();
      expect(res.headers['access-control-expose-headers']).toBeUndefined();
    });

    it('rejects foreign origin on preflight and mutating requests to /admin', async () => {
      const preflight = await request(app)
        .options('/api/v1/admin/ping')
        .set('Origin', 'https://evil.com')
        .set('Access-Control-Request-Method', 'POST');

      // Preflight does not emit Allow-Origin for evil.com
      expect(preflight.headers['access-control-allow-origin']).toBeUndefined();

      // Mutating request is rejected with 403 Forbidden
      const mutating = await request(app)
        .post('/api/v1/admin/ping')
        .set('Origin', 'https://evil.com')
        .set('Content-Type', 'application/json')
        .send({ data: 1 });

      expect(mutating.status).toBe(403);
      expect(mutating.body.error.code).toBe('FORBIDDEN');
    });

    it('rejects "null" origin on mutating requests to /admin', async () => {
      const mutating = await request(app)
        .post('/api/v1/admin/ping')
        .set('Origin', 'null')
        .set('Content-Type', 'application/json')
        .send({ data: 1 });

      expect(mutating.status).toBe(403);
      expect(mutating.body.error.code).toBe('FORBIDDEN');
    });

    it('rejects WEB_ORIGIN on /admin routes (wrong-route origin check)', async () => {
      const mutating = await request(app)
        .post('/api/v1/admin/ping')
        .set('Origin', mockTestEnv.WEB_ORIGIN)
        .set('Content-Type', 'application/json')
        .send({ data: 1 });

      expect(mutating.status).toBe(403);
      expect(mutating.body.error.code).toBe('FORBIDDEN');
    });
  });

  describe('/public/leads Route CORS Policy (WEB_ORIGIN only)', () => {
    it('allows WEB_ORIGIN on POST /api/v1/public/leads without credentials', async () => {
      const res = await request(app)
        .post('/api/v1/public/leads')
        .set('Origin', mockTestEnv.WEB_ORIGIN)
        .set('Content-Type', 'application/json')
        .send({ data: 'lead' });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.headers['access-control-allow-origin']).toBe(mockTestEnv.WEB_ORIGIN);
      expect(res.headers['access-control-allow-credentials']).toBeUndefined();
    });

    it('rejects ADMIN_ORIGIN on POST /api/v1/public/leads (wrong-route origin check)', async () => {
      const res = await request(app)
        .post('/api/v1/public/leads')
        .set('Origin', mockTestEnv.ADMIN_ORIGIN)
        .set('Content-Type', 'application/json')
        .send({ data: 'lead' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('rejects foreign origin on POST /api/v1/public/leads', async () => {
      const res = await request(app)
        .post('/api/v1/public/leads')
        .set('Origin', 'https://attacker.org')
        .set('Content-Type', 'application/json')
        .send({ data: 'lead' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('a 429 response from an allowed Origin carries Access-Control-Expose-Headers including Retry-After (D10)', async () => {
      const burstIp = '198.51.100.99';
      const validPayload = {
        name: 'Jane Doe',
        email: 'burst@example.com',
        interestCategory: 'security',
        message: 'Hello, looking for a penetration test consultation.',
        consent: true,
        turnstileToken: 'test-token',
      };

      for (let i = 0; i < 5; i++) {
        await request(app)
          .post('/api/v1/public/leads')
          .set('Origin', mockTestEnv.WEB_ORIGIN)
          .set('X-Forwarded-For', burstIp)
          .set('Content-Type', 'application/json')
          .send({ ...validPayload, email: `burst${i}@example.com` });
      }

      const res429 = await request(app)
        .post('/api/v1/public/leads')
        .set('Origin', mockTestEnv.WEB_ORIGIN)
        .set('X-Forwarded-For', burstIp)
        .set('Content-Type', 'application/json')
        .send({ ...validPayload, email: 'burst_final@example.com' });

      expect(res429.status).toBe(429);
      expect(res429.headers['access-control-allow-origin']).toBe(mockTestEnv.WEB_ORIGIN);
      expect(res429.headers['access-control-expose-headers']).toContain('Retry-After');
      expect(res429.headers['retry-after']).toBeDefined();
    });

    it('a mismatched Origin getting 429 or 403 gets no CORS headers (D10)', async () => {
      const resMismatched = await request(app)
        .post('/api/v1/public/leads')
        .set('Origin', 'https://mismatched.org')
        .set('Content-Type', 'application/json')
        .send({});

      expect(resMismatched.status).toBe(403);
      expect(resMismatched.headers['access-control-allow-origin']).toBeUndefined();
      expect(resMismatched.headers['access-control-expose-headers']).toBeUndefined();
    });

    it('preflight OPTIONS behavior on /api/v1/public/leads is unchanged (D10)', async () => {
      const preflight = await request(app)
        .options('/api/v1/public/leads')
        .set('Origin', mockTestEnv.WEB_ORIGIN)
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'Content-Type,X-Request-Id');

      expect(preflight.status).toBe(204);
      expect(preflight.headers['access-control-allow-origin']).toBe(mockTestEnv.WEB_ORIGIN);
      expect(preflight.headers['access-control-allow-methods']).toContain('POST');
      expect(preflight.headers['access-control-max-age']).toBe('600');
    });
  });

  describe('Missing Origin & Public Read Endpoints', () => {
    it('allows server-to-server / health requests with missing Origin header', async () => {
      const res = await request(app).get('/api/v1/health');
      expect(res.status).toBe(200);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('public GET endpoints emit no CORS headers', async () => {
      const res = await request(app)
        .get('/api/v1/public/services')
        .set('Origin', 'https://any-site.com');

      expect(res.status).toBe(200);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });
  });

  describe('Origin bypass and casing/path variants (SEC-008)', () => {
    it('rejects POST /api/v1/ADMIN/auth/login with no Origin (403 or 404)', async () => {
      const res = await request(app).post('/api/v1/ADMIN/auth/login');
      expect([403, 404]).toContain(res.status);
    });

    it('rejects POST /api/v1/ADMIN/auth/login with Origin https://evil.com (403 or 404)', async () => {
      const res = await request(app)
        .post('/api/v1/ADMIN/auth/login')
        .set('Origin', 'https://evil.com');
      expect([403, 404]).toContain(res.status);
    });

    it('rejects POST /api/v1/admin/auth/login with Origin https://evil.com (403)', async () => {
      const res = await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', 'https://evil.com');
      expect(res.status).toBe(403);
    });

    it('rejects trailing-slash variant POST /api/v1/admin/auth/login/ (403 or 404)', async () => {
      const res = await request(app)
        .post('/api/v1/admin/auth/login/')
        .set('Origin', 'https://evil.com');
      expect([403, 404]).toContain(res.status);
    });

    it('rejects double-slash variant POST /api/v1/admin//auth/login (403 or 404)', async () => {
      const res = await request(app)
        .post('/api/v1/admin//auth/login')
        .set('Origin', 'https://evil.com');
      expect([403, 404]).toContain(res.status);
    });

    it('rejects URL-encoded variant POST /api/v1/%61dmin/auth/login (403 or 404)', async () => {
      const res = await request(app)
        .post('/api/v1/%61dmin/auth/login')
        .set('Origin', 'https://evil.com');
      expect([403, 404]).toContain(res.status);
    });
  });
});
