import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { createApp } from '../app.js';
import { mockTestEnv } from './testEnv.js';
import { User, Session, LoginThrottle, type UserDocument } from '../models/index.js';
import * as passwordModule from '../lib/password.js';
import {
  hashPassword,
  PerIpHashLimiter,
  Argon2Queue,
  defaultArgon2Config,
} from '../lib/password.js';
import { getSessionCookieName } from '../lib/cookie.js';
import { createSession, computeCsrfToken, promoteSessionToAuthenticated } from '../services/session.js';

describe('Milestone M4a.1 — Security Guards, Isolations & Automated Route Audit', () => {
  let dbHandle: TestDatabaseHandle;
  const testEnv = { ...mockTestEnv, TRUST_PROXY_HOPS: 1 };
  let app: Express;
  const cookieName = getSessionCookieName(testEnv);
  const adminOrigin = testEnv.ADMIN_ORIGIN;

  const validPassword = 'StrongPassword2026!#Valid';
  let activeAdminUser: UserDocument;

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    await User.createIndexes();
    await Session.createIndexes();
    await LoginThrottle.createIndexes();
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    app = createApp({ env: testEnv });
    await User.deleteMany({});
    await Session.deleteMany({});
    await LoginThrottle.deleteMany({});

    const passwordHash = await hashPassword(validPassword, defaultArgon2Config, '127.0.0.1');
    activeAdminUser = await User.create({
      email: 'admin@example.com',
      name: 'Active Admin',
      passwordHash,
      role: 'admin',
      isActive: true,
      mfa: {
        enabled: true,
        secretEnc: 'enc-totp-secret',
        recoveryCodeHashes: [],
      },
      failedLoginCount: 0,
      lockedUntil: null,
      failedPasswordReauthCount: 0,
      passwordChangedAt: new Date(),
    });
  });

  describe('1(a) Argon2 Per-IP Isolation', () => {
    it('saturating hashing requests from IP A does not starve or block IP B', async () => {
      // Global queue has 4 slots; limiter allows 1 active per IP
      const globalQueue = new Argon2Queue(4, 16, 5000);
      const limiter = new PerIpHashLimiter(1, globalQueue);

      const ipA = '198.51.100.1';
      const ipB = '198.51.100.2';

      const executionOrder: string[] = [];

      // Create a slow task taking 60ms
      const makeTask = (id: string, ms = 60) => async () => {
        await new Promise((resolve) => setTimeout(resolve, ms));
        executionOrder.push(id);
        return id;
      };

      // IP A launches 3 tasks concurrently.
      // With maxPerIp=1, A1 runs in global queue, while A2 and A3 wait in IP A's private queue.
      const pA1 = limiter.run(ipA, makeTask('A1', 70));
      const pA2 = limiter.run(ipA, makeTask('A2', 40));
      const pA3 = limiter.run(ipA, makeTask('A3', 40));

      // Small tick so A1 acquires the slot
      await new Promise((resolve) => setTimeout(resolve, 5));

      // IP B launches 1 task while IP A is still busy with A1, A2, A3
      const pB1 = limiter.run(ipB, makeTask('B1', 40));

      await Promise.all([pA1, pA2, pA3, pB1]);

      // B1 finishes BEFORE A2 and A3 because IP A was throttled to 1 concurrent in-flight slot
      // and B1 immediately grabbed an open slot in the 4-slot global queue
      expect(executionOrder.indexOf('B1')).toBeLessThan(executionOrder.indexOf('A2'));
      expect(executionOrder.indexOf('B1')).toBeLessThan(executionOrder.indexOf('A3'));
    });
  });

  describe('1(b) Login IP Rate Limit (20 per 15 min) Applied BEFORE Queue', () => {
    it('applies IP rate limit before password verification and returns 429 with Retry-After', async () => {
      const testIp = '203.0.113.250';
      const verifyPasswordSpy = vi.spyOn(passwordModule, 'verifyPassword');

      // Fire 20 requests from testIp with distinct emails -> all reach credential verification (returning 401)
      for (let i = 0; i < 20; i++) {
        const res = await request(app)
          .post('/api/v1/admin/auth/login')
          .set('Origin', adminOrigin)
          .set('X-Forwarded-For', testIp)
          .send({ email: `unknown-${i}@example.com`, password: 'WrongPassword123!' });
        expect(res.status).toBe(401);
      }

      const callsAfter20 = verifyPasswordSpy.mock.calls.length;
      expect(callsAfter20).toBeLessThanOrEqual(20);

      // 21st request from same IP: must be rejected with 429 RATE_LIMITED by IP rate limiter BEFORE password check
      const blockedRes = await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .set('X-Forwarded-For', testIp)
        .send({ email: 'admin@example.com', password: validPassword });

      // Assert (a) 21st returns 429 with a positive integer Retry-After header
      expect(blockedRes.status).toBe(429);
      expect(blockedRes.body.error.code).toBe('RATE_LIMITED');
      expect(blockedRes.headers['retry-after']).toBeDefined();
      const retryAfter = Number(blockedRes.headers['retry-after']);
      expect(Number.isInteger(retryAfter)).toBe(true);
      expect(retryAfter).toBeGreaterThan(0);

      // Assert (b) verifyPassword was called at most 20 times in total and NOT for the 429 request
      expect(verifyPasswordSpy.mock.calls.length).toBe(callsAfter20);
      expect(verifyPasswordSpy.mock.calls.length).toBeLessThanOrEqual(20);

      verifyPasswordSpy.mockRestore();
    }, 20000);

    it('account lockout: 4th consecutive failed attempt for the same email returns 429 and skips password verification', async () => {
      const distinctIp = '203.0.113.251';
      for (let i = 0; i < 3; i++) {
        const res = await request(app)
          .post('/api/v1/admin/auth/login')
          .set('Origin', adminOrigin)
          .set('X-Forwarded-For', distinctIp)
          .send({ email: 'admin@example.com', password: 'WrongPassword123!' });
        expect(res.status).toBe(401);
      }

      const verifyPasswordSpy = vi.spyOn(passwordModule, 'verifyPassword');

      const lockedRes = await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .set('X-Forwarded-For', distinctIp)
        .send({ email: 'admin@example.com', password: validPassword });

      expect(lockedRes.status).toBe(429);
      expect(lockedRes.body.error.code).toBe('RATE_LIMITED');
      expect(verifyPasswordSpy).not.toHaveBeenCalled();
      expect(lockedRes.headers['retry-after']).toBeDefined();
      const retryAfter = Number(lockedRes.headers['retry-after']);
      expect(Number.isInteger(retryAfter)).toBe(true);
      expect(retryAfter).toBeGreaterThan(0);

      verifyPasswordSpy.mockRestore();
    });
  });

  describe('1(c) NoSQL Injection Payloads on Login Fields (SEC-031)', () => {
    it('rejects NoSQL injection objects and arrays on email and password with 400 VALIDATION_ERROR', async () => {
      const maliciousPayloads = [
        { email: { $gt: '' }, password: validPassword },
        { email: { $ne: null }, password: validPassword },
        { email: ['admin@example.com'], password: validPassword },
        { email: 'admin@example.com', password: { $gt: '' } },
        { email: 'admin@example.com', password: { $ne: null } },
        { email: 'admin@example.com', password: { $regex: '.*' } },
        { email: {}, password: {} },
        { email: { $where: 'sleep(1000)' }, password: validPassword },
      ];

      for (const payload of maliciousPayloads) {
        const res = await request(app)
          .post('/api/v1/admin/auth/login')
          .set('Origin', adminOrigin)
          .send(payload);

        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
      }

      // Ensure no sessions were created
      expect(await Session.countDocuments()).toBe(0);
    });
  });

  describe('1(d) Automated Route-Table Test (SEC-023)', () => {
    /**
     * Walks Express router layer stack to dynamically discover all registered /api/v1/admin routes.
     * Asserts that ANY admin route requires authentication (401 without session)
     * and MFA verification (403 with pending_mfa session).
     */
    interface RouterLayer {
      route?: {
        path: string;
        methods: Record<string, boolean>;
      };
      name?: string;
      handle?: {
        stack?: RouterLayer[];
      };
      regexp?: {
        source: string;
        fast_slash?: boolean;
      };
    }

    interface ExpressWithRouter extends Express {
      router?: {
        stack?: RouterLayer[];
      };
      _router?: {
        stack?: RouterLayer[];
      };
    }

    function extractAdminRoutes(expressApp: Express): Array<{ method: string; path: string }> {
      const results: Array<{ method: string; path: string }> = [];

      function cleanMount(src: string): string {
        return (
          '/' +
          src
            .replace(/^\^\\?/, '')
            .replace(/\\\//g, '/')
            .split('/?(?=')[0]
            .split('(?=')[0]
            .replace(/[^a-zA-Z0-9_\-/:*]/g, '')
            .replace(/\/+/g, '/')
        );
      }

      function walkStack(stack: RouterLayer[], currentPath = '') {
        for (const layer of stack) {
          if (layer.route && layer.route.path) {
            const fullPath = (currentPath + (layer.route.path === '/' ? '' : layer.route.path)).replace(/\/+/g, '/');
            const methods = Object.keys(layer.route.methods).map((m) => m.toUpperCase());
            for (const method of methods) {
              results.push({ method, path: fullPath });
            }
          } else if (layer.handle && layer.handle.stack) {
            let mount = (layer.handle as { mountpath?: string }).mountpath || '';
            if (!mount && layer.regexp && !layer.regexp.fast_slash) {
              mount = cleanMount(layer.regexp.source);
            }
            walkStack(layer.handle.stack, (currentPath + mount).replace(/\/+/g, '/'));
          }
        }
      }

      const routerApp = expressApp as ExpressWithRouter;
      const routerObj = routerApp.router || routerApp._router;
      if (routerObj?.stack) {
        walkStack(routerObj.stack);
      }

      return results.filter((r) => r.path.startsWith('/api/v1/admin'));
    }

    it('asserts 401 unauthenticated and 403 pending_mfa on all protected admin routes automatically', async () => {
      const routes = extractAdminRoutes(app);
      expect(routes.length).toBeGreaterThan(0);

      // Exempt public/unauthenticated endpoints and session-specific endpoints
      const publicEndpoints = new Set([
        'POST /api/v1/admin/auth/login',
        'POST /api/v1/admin/auth/mfa/enroll/initiate',
        'POST /api/v1/admin/auth/accept-invite',
      ]);

      const pendingAllowedEndpoints = new Set([
        'GET /api/v1/admin/auth/csrf',
        'POST /api/v1/admin/auth/logout',
        'POST /api/v1/admin/auth/mfa/verify',
      ]);

      // Create a pending_mfa session for testing 403 enforcement
      const { sessionToken: pendingToken } = await createSession({
        userId: activeAdminUser._id,
        stage: 'pending_mfa',
        ipHash: 'ip-hash',
        userAgent: 'TestBrowser',
      });

      for (const route of routes) {
        const routeKey = `${route.method} ${route.path}`;
        if (publicEndpoints.has(routeKey)) {
          continue;
        }

        // Concrete path for parameterized routes
        const testPath = route.path
          .replace(':publicId', '00000000-0000-0000-0000-000000000000')
          .replace(':id', '507f1f77bcf86cd799439011')
          .replace(':param', 'test-id');

        // 1. Without session -> assert 401 UNAUTHORIZED
        const unauthReq = request(app)[route.method.toLowerCase() as 'get' | 'post' | 'delete'](testPath)
          .set('Origin', adminOrigin);

        if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(route.method)) {
          unauthReq.send({});
        }

        const unauthRes = await unauthReq;
        expect(
          unauthRes.status,
          `Route ${routeKey} without session should return 401 UNAUTHORIZED, but got ${unauthRes.status}`,
        ).toBe(401);

        // 2. With pending_mfa session -> assert 403 (MFA_REQUIRED or FORBIDDEN_STAGE) unless pending allowed
        if (!pendingAllowedEndpoints.has(routeKey)) {
          const pendingReq = request(app)[route.method.toLowerCase() as 'get' | 'post' | 'delete'](testPath)
            .set('Origin', adminOrigin)
            .set('Cookie', `${cookieName}=${pendingToken}`);

          if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(route.method)) {
            pendingReq.send({});
          }

          const pendingRes = await pendingReq;
          expect(
            pendingRes.status,
            `Route ${routeKey} with pending_mfa session should return 403, but got ${pendingRes.status}`,
          ).toBe(403);
          expect(['MFA_REQUIRED', 'FORBIDDEN']).toContain(pendingRes.body.error.code);
        }
      }
    });
  });

  describe('1(e) HTTP-Level Concurrent Login Test', () => {
    it('handles parallel correct and incorrect login attempts concurrently without race conditions', async () => {
      const results = await Promise.all([
        request(app)
          .post('/api/v1/admin/auth/login')
          .set('Origin', adminOrigin)
          .send({ email: 'admin@example.com', password: 'WrongPassword123!' }),
        request(app)
          .post('/api/v1/admin/auth/login')
          .set('Origin', adminOrigin)
          .send({ email: 'admin@example.com', password: validPassword }),
        request(app)
          .post('/api/v1/admin/auth/login')
          .set('Origin', adminOrigin)
          .send({ email: 'admin@example.com', password: 'AnotherWrongPassword!' }),
      ]);

      const statuses = results.map((r) => r.status);
      expect(statuses).toContain(200);
      expect(statuses).toContain(401);

      const successResult = results.find((r) => r.status === 200);
      expect(successResult?.body).toEqual({ stage: 'pending_mfa' });
    });
  });

  describe('1(f) Session Fixation Defense', () => {
    it('ignores pre-planted cookie values and issues fresh cryptographically random session tokens', async () => {
      const attackerPreplantedToken = 'attacker_preplanted_random_sid_token_43ch';

      const res = await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .set('Cookie', `${cookieName}=${attackerPreplantedToken}`)
        .send({ email: 'admin@example.com', password: validPassword });

      expect(res.status).toBe(200);

      // Verify Set-Cookie issues a completely new token
      const cookies = res.headers['set-cookie'] as unknown as string[];
      expect(cookies).toBeDefined();
      const sessionCookieStr = cookies.find((c) => c.includes(`${cookieName}=`));
      expect(sessionCookieStr).toBeDefined();
      expect(sessionCookieStr).not.toContain(attackerPreplantedToken);

      // Verify attacker's preplanted token does not exist in MongoDB
      const foundAttackerSession = await Session.findOne({ sessionIdHash: attackerPreplantedToken });
      expect(foundAttackerSession).toBeNull();
    });
  });

  describe('1(g) Retry-After Header on 429 Lockout', () => {
    it('returns positive integer Retry-After header on LoginThrottle lockout responses', async () => {
      // Fail 3 times to trigger lockout
      for (let i = 0; i < 3; i++) {
        await request(app)
          .post('/api/v1/admin/auth/login')
          .set('Origin', adminOrigin)
          .send({ email: 'admin@example.com', password: 'WrongPassword123!' });
      }

      // Next attempt: lockout 429
      const lockedRes = await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .send({ email: 'admin@example.com', password: validPassword });

      expect(lockedRes.status).toBe(429);
      expect(lockedRes.headers['retry-after']).toBeDefined();
      const retryAfterSec = parseInt(lockedRes.headers['retry-after'], 10);
      expect(retryAfterSec).toBeGreaterThan(0);
      expect(retryAfterSec).toBeLessThanOrEqual(60);
    });
  });

  describe('2. Session Capping (SEC-007)', () => {
    it('caps pending sessions at 3 per user and authenticated sessions at 10 per user (replaces oldest)', async () => {
      // 1. Pending session cap: max 3
      const p1 = await createSession({ userId: activeAdminUser._id, stage: 'pending_mfa', ipHash: 'h1', userAgent: 'u1' });
      const p2 = await createSession({ userId: activeAdminUser._id, stage: 'pending_mfa', ipHash: 'h2', userAgent: 'u2' });
      const p3 = await createSession({ userId: activeAdminUser._id, stage: 'pending_mfa', ipHash: 'h3', userAgent: 'u3' });

      expect(await Session.countDocuments({ userId: activeAdminUser._id, stage: 'pending_mfa' })).toBe(3);

      // 4th pending session replaces oldest (p1)
      const p4 = await createSession({ userId: activeAdminUser._id, stage: 'pending_mfa', ipHash: 'h4', userAgent: 'u4' });

      expect(await Session.countDocuments({ userId: activeAdminUser._id, stage: 'pending_mfa' })).toBe(3);
      expect(await Session.findById(p1.session._id)).toBeNull();
      expect(await Session.findById(p2.session._id)).not.toBeNull();
      expect(await Session.findById(p3.session._id)).not.toBeNull();
      expect(await Session.findById(p4.session._id)).not.toBeNull();

      // Clean up pending
      await Session.deleteMany({});

      // 2. Authenticated session cap: max 10
      const authSessions = [];
      for (let i = 0; i < 10; i++) {
        const s = await createSession({ userId: activeAdminUser._id, stage: 'authenticated', ipHash: `h${i}`, userAgent: `u${i}` });
        authSessions.push(s);
      }

      expect(await Session.countDocuments({ userId: activeAdminUser._id, stage: 'authenticated' })).toBe(10);

      // Promote an 11th session
      const pending11 = await createSession({ userId: activeAdminUser._id, stage: 'pending_mfa', ipHash: 'h11', userAgent: 'u11' });
      await promoteSessionToAuthenticated(pending11.session);

      expect(await Session.countDocuments({ userId: activeAdminUser._id, stage: 'authenticated' })).toBe(10);
      expect(await Session.findById(authSessions[0].session._id)).toBeNull();
      expect(await Session.findById(authSessions[9].session._id)).not.toBeNull();
      expect(await Session.findById(pending11.session._id)).not.toBeNull();
    });
  });

  describe('3. currentPassword Failure Counter Persisted in MongoDB (SEC-009)', () => {
    it('persists failedPasswordReauthCount in the User MongoDB collection across requests and resets only on success', async () => {
      const { sessionToken, session } = await createSession({
        userId: activeAdminUser._id,
        stage: 'authenticated',
        ipHash: 'ip-hash',
        userAgent: 'Browser/1.0',
      });
      const csrfToken = computeCsrfToken(session.sessionIdHash, activeAdminUser._id, mockTestEnv.SESSION_SECRET);

      // Initial state: failedPasswordReauthCount is 0
      let userInDb = await User.findById(activeAdminUser._id);
      expect(userInDb?.failedPasswordReauthCount).toBe(0);

      // Attempt 1: wrong password -> increments to 1 in MongoDB
      const res1 = await request(app)
        .post('/api/v1/admin/auth/change-password')
        .set('Origin', adminOrigin)
        .set('Cookie', `${cookieName}=${sessionToken}`)
        .set('X-CSRF-Token', csrfToken)
        .send({ currentPassword: 'WrongPassword123!', newPassword: 'NewValidPassword2026!#Strong' });

      expect(res1.status).toBe(400);
      userInDb = await User.findById(activeAdminUser._id);
      expect(userInDb?.failedPasswordReauthCount).toBe(1);

      // Attempt 2: wrong password -> increments to 2 in MongoDB
      const res2 = await request(app)
        .post('/api/v1/admin/auth/change-password')
        .set('Origin', adminOrigin)
        .set('Cookie', `${cookieName}=${sessionToken}`)
        .set('X-CSRF-Token', csrfToken)
        .send({ currentPassword: 'WrongPassword123!', newPassword: 'NewValidPassword2026!#Strong' });

      expect(res2.status).toBe(400);
      userInDb = await User.findById(activeAdminUser._id);
      expect(userInDb?.failedPasswordReauthCount).toBe(2);

      // Attempt 3: correct password -> resets to 0 in MongoDB
      const res3 = await request(app)
        .post('/api/v1/admin/auth/change-password')
        .set('Origin', adminOrigin)
        .set('Cookie', `${cookieName}=${sessionToken}`)
        .set('X-CSRF-Token', csrfToken)
        .send({ currentPassword: validPassword, newPassword: 'NewValidPassword2026!#Strong' });

      expect(res3.status).toBe(200);
      userInDb = await User.findById(activeAdminUser._id);
      expect(userInDb?.failedPasswordReauthCount).toBe(0);
    });
  });
});
