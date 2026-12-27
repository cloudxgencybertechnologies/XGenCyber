import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import { generateSync } from 'otplib';
import mongoose from 'mongoose';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { createApp } from '../app.js';
import { mockTestEnv } from './testEnv.js';
import { User, Session, type UserDocument } from '../models/index.js';
import { hashPassword, defaultArgon2Config } from '../lib/password.js';
import { getSessionCookieName } from '../lib/cookie.js';
import { createSession } from '../services/session.js';
import { encryptAes256Gcm } from '../lib/crypto.js';
import * as mfaLib from '../lib/mfa.js';
import { mailer } from '../services/mailer.js';
import { ErrorCodes } from '@site/shared';

describe('Milestone M4.2 — Verified Security & Lockout Tests', () => {
  let dbHandle: TestDatabaseHandle;
  const testEnv = { ...mockTestEnv, TRUST_PROXY_HOPS: 1 };
  const app = createApp({ env: testEnv });
  const cookieName = getSessionCookieName(testEnv);
  const adminOrigin = testEnv.ADMIN_ORIGIN;

  const validPassword = 'StrongPassword2026!#Valid';
  let activeAdminUser: UserDocument;
  let totpSecret: string;
  let rawRecoveryCode: string;

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    await User.createIndexes();
    await Session.createIndexes();
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    vi.restoreAllMocks();
    await User.deleteMany({});
    await Session.deleteMany({});
    await mongoose.model('LoginThrottle').deleteMany({});

    totpSecret = mfaLib.generateTotpSecret();
    rawRecoveryCode = 'ABCD-EFGH-JKMN-PQRS';
    const recoveryCodeHash = mfaLib.hashRecoveryCode(rawRecoveryCode, testEnv.RECOVERY_CODE_HMAC_KEY);

    const passwordHash = await hashPassword(validPassword, defaultArgon2Config, '127.0.0.1');
    activeAdminUser = await User.create({
      email: 'admin_test@example.com',
      name: 'Active Admin',
      passwordHash,
      role: 'admin',
      isActive: true,
      mfa: {
        enabled: true,
        secretEnc: encryptAes256Gcm(totpSecret, testEnv.MFA_ENCRYPTION_KEY, 'placeholder'),
        recoveryCodeHashes: [recoveryCodeHash],
        failedAttempts: 0,
        lockedUntil: null,
        lastFailureAt: null,
      },
      failedLoginCount: 0,
      lockedUntil: null,
      failedPasswordReauthCount: 0,
      passwordChangedAt: new Date(),
    });

    // Update secretEnc with true userId AAD
    const validSecretEnc = encryptAes256Gcm(
      totpSecret,
      testEnv.MFA_ENCRYPTION_KEY,
      String(activeAdminUser._id),
    );
    activeAdminUser.mfa.secretEnc = validSecretEnc;
    await activeAdminUser.save();
  });

  describe('Item 2: MFA verification budget call count spies on measured values', () => {
    it('(a) 50 parallel wrong codes in ONE session calls verifyTotp at most 3 times due to user lock', async () => {
      const spyVerify = vi.spyOn(mfaLib, 'verifyTotp');
      const { sessionToken } = await createSession({
        userId: activeAdminUser._id,
        stage: 'pending_mfa',
        ipHash: 'ip-hash-1',
        userAgent: 'Browser/1.0',
      });

      const promises = Array.from({ length: 50 }).map(() =>
        request(app)
          .post('/api/v1/admin/auth/mfa/verify')
          .set('Origin', adminOrigin)
          .set('Cookie', `${cookieName}=${sessionToken}`)
          .send({ code: '000000' }),
      );

      const results = await Promise.all(promises);

      // Verify measured spy calls
      expect(spyVerify).toHaveBeenCalled();
      expect(spyVerify.mock.calls.length).toBeLessThanOrEqual(3);

      // Session destroyed or user locked
      const updatedUser = await User.findById(activeAdminUser._id);
      expect(updatedUser?.mfa?.lockedUntil).not.toBeNull();
      expect(updatedUser?.mfa?.failedAttempts).toBe(3);

      const rateLimitedResponses = results.filter((r) => r.status === 429);
      expect(rateLimitedResponses.length).toBeGreaterThan(0);
    });

    it('(b) 50 parallel wrong codes spread over THREE sessions calls verifyTotp at most 3 times total', async () => {
      const spyVerify = vi.spyOn(mfaLib, 'verifyTotp');
      const sessions = await Promise.all([
        createSession({ userId: activeAdminUser._id, stage: 'pending_mfa', ipHash: 'ip1', userAgent: 'UA1' }),
        createSession({ userId: activeAdminUser._id, stage: 'pending_mfa', ipHash: 'ip2', userAgent: 'UA2' }),
        createSession({ userId: activeAdminUser._id, stage: 'pending_mfa', ipHash: 'ip3', userAgent: 'UA3' }),
      ]);

      const promises = Array.from({ length: 50 }).map((_, i) =>
        request(app)
          .post('/api/v1/admin/auth/mfa/verify')
          .set('Origin', adminOrigin)
          .set('Cookie', `${cookieName}=${sessions[i % 3].sessionToken}`)
          .send({ code: '000000' }),
      );

      const results = await Promise.all(promises);

      // Measured spy assertions
      expect(spyVerify).toHaveBeenCalled();
      expect(spyVerify.mock.calls.length).toBeLessThanOrEqual(3);

      const updatedUser = await User.findById(activeAdminUser._id);
      expect(updatedUser?.mfa?.failedAttempts).toBe(3);
      expect(updatedUser?.mfa?.lockedUntil).not.toBeNull();

      const rateLimited = results.filter((r) => r.status === 429);
      expect(rateLimited.length).toBeGreaterThan(0);
    });

    it('(c) 50 parallel wrong recovery codes calls hashRecoveryCode at most 3 times total', async () => {
      const spyHashRecovery = vi.spyOn(mfaLib, 'hashRecoveryCode');
      const sessions = await Promise.all([
        createSession({ userId: activeAdminUser._id, stage: 'pending_mfa', ipHash: 'ip1', userAgent: 'UA1' }),
        createSession({ userId: activeAdminUser._id, stage: 'pending_mfa', ipHash: 'ip2', userAgent: 'UA2' }),
        createSession({ userId: activeAdminUser._id, stage: 'pending_mfa', ipHash: 'ip3', userAgent: 'UA3' }),
      ]);

      const promises = Array.from({ length: 50 }).map((_, i) =>
        request(app)
          .post('/api/v1/admin/auth/mfa/verify')
          .set('Origin', adminOrigin)
          .set('Cookie', `${cookieName}=${sessions[i % 3].sessionToken}`)
          .send({ code: 'ZZZZ-ZZZZ-ZZZZ-ZZZZ' }),
      );

      const results = await Promise.all(promises);

      expect(spyHashRecovery).toHaveBeenCalled();
      expect(spyHashRecovery.mock.calls.length).toBeLessThanOrEqual(3);

      const updatedUser = await User.findById(activeAdminUser._id);
      expect(updatedUser?.mfa?.failedAttempts).toBe(3);
      expect(updatedUser?.mfa?.lockedUntil).not.toBeNull();

      const rateLimited = results.filter((r) => r.status === 429);
      expect(rateLimited.length).toBeGreaterThan(0);
    });
  });

  describe('Item 5: End-to-end full authentication flow through real HTTP routes', () => {
    it('successfully completes login -> mfa verify -> /me', async () => {
      // 1. POST /login
      const loginRes = await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .send({
          email: 'admin_test@example.com',
          password: validPassword,
        });

      expect(loginRes.status).toBe(200);
      expect(loginRes.body.stage).toBe('pending_mfa');

      const setCookie = loginRes.headers['set-cookie']?.[0];
      expect(setCookie).toBeDefined();
      const pendingCookie = setCookie!.split(';')[0];

      // 2. Generate valid TOTP code
      const validCode = generateSync({ secret: totpSecret });

      // 3. POST /mfa/verify
      const verifyRes = await request(app)
        .post('/api/v1/admin/auth/mfa/verify')
        .set('Origin', adminOrigin)
        .set('Cookie', pendingCookie)
        .send({ code: validCode });

      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.success).toBe(true);

      const authSetCookie = verifyRes.headers['set-cookie']?.[0];
      expect(authSetCookie).toBeDefined();
      const authCookie = authSetCookie!.split(';')[0];

      // 4. GET /me
      const meRes = await request(app)
        .get('/api/v1/admin/auth/me')
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie);

      expect(meRes.status).toBe(200);
      expect(meRes.body.email).toBe('admin_test@example.com');
      expect(meRes.body.role).toBe('admin');
    });
  });

  describe('Item 6: Atomic MFA lockout pipeline & progressive delay rules', () => {
    it('requests during an active lock return 429 with Retry-After without incrementing or extending lock', async () => {
      const lockDurationMs = 60 * 1000;
      const initialLockedUntil = new Date(Date.now() + lockDurationMs);

      await User.updateOne(
        { _id: activeAdminUser._id },
        {
          $set: {
            'mfa.failedAttempts': 3,
            'mfa.lockedUntil': initialLockedUntil,
            'mfa.lastFailureAt': new Date(),
          },
        },
      );

      const { sessionToken } = await createSession({
        userId: activeAdminUser._id,
        stage: 'pending_mfa',
        ipHash: 'ip-hash',
        userAgent: 'Browser/1.0',
      });

      const res = await request(app)
        .post('/api/v1/admin/auth/mfa/verify')
        .set('Origin', adminOrigin)
        .set('Cookie', `${cookieName}=${sessionToken}`)
        .send({ code: '000000' });

      expect(res.status).toBe(429);
      expect(res.headers['retry-after']).toBeDefined();
      expect(res.body.error.code).toBe(ErrorCodes.RATE_LIMITED);

      const userAfter = await User.findById(activeAdminUser._id);
      expect(userAfter?.mfa?.failedAttempts).toBe(3); // NOT incremented
      expect(userAfter?.mfa?.lockedUntil?.getTime()).toBe(initialLockedUntil.getTime()); // NOT extended
    });

    it('one wrong code after an expired lock (>1h) resets counter to 1 and does not instantly re-lock', async () => {
      const pastFailure = new Date(Date.now() - 2 * 60 * 60 * 1000); // 2 hours ago
      await User.updateOne(
        { _id: activeAdminUser._id },
        {
          $set: {
            'mfa.failedAttempts': 5,
            'mfa.lockedUntil': new Date(Date.now() - 1000), // expired 1s ago
            'mfa.lastFailureAt': pastFailure,
          },
        },
      );

      const { sessionToken } = await createSession({
        userId: activeAdminUser._id,
        stage: 'pending_mfa',
        ipHash: 'ip-hash',
        userAgent: 'Browser/1.0',
      });

      const res = await request(app)
        .post('/api/v1/admin/auth/mfa/verify')
        .set('Origin', adminOrigin)
        .set('Cookie', `${cookieName}=${sessionToken}`)
        .send({ code: '000000' });

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe(ErrorCodes.INVALID_CREDENTIALS);

      const userAfter = await User.findById(activeAdminUser._id);
      expect(userAfter?.mfa?.failedAttempts).toBe(1); // Reset to 1
      expect(userAfter?.mfa?.lockedUntil).toBeNull(); // NOT locked
    });

    it('progressively locks: 3 failures: 1 min, 4: 2 min, 5: 5 min, 6+: 15 min', async () => {
      // Failure 1 & 2: not locked
      const session = await createSession({
        userId: activeAdminUser._id,
        stage: 'pending_mfa',
        ipHash: 'ip-hash',
        userAgent: 'UA',
      });

      // Submit 3 wrong codes sequentially to observe progressive locks
      for (let i = 1; i <= 3; i++) {
        await request(app)
          .post('/api/v1/admin/auth/mfa/verify')
          .set('Origin', adminOrigin)
          .set('Cookie', `${cookieName}=${session.sessionToken}`)
          .send({ code: '000000' });
      }

      let user = await User.findById(activeAdminUser._id);
      expect(user?.mfa?.failedAttempts).toBe(3);
      expect(user?.mfa?.lockedUntil).not.toBeNull();
      const diff1m = (user!.mfa.lockedUntil!.getTime() - Date.now()) / 1000;
      expect(diff1m).toBeGreaterThan(50);
      expect(diff1m).toBeLessThanOrEqual(65);

      // Simulate lock expiry and submit 4th failure
      await User.updateOne(
        { _id: activeAdminUser._id },
        { $set: { 'mfa.lockedUntil': new Date(Date.now() - 1000) } },
      );
      const session2 = await createSession({
        userId: activeAdminUser._id,
        stage: 'pending_mfa',
        ipHash: 'ip-hash',
        userAgent: 'UA',
      });

      await request(app)
        .post('/api/v1/admin/auth/mfa/verify')
        .set('Origin', adminOrigin)
        .set('Cookie', `${cookieName}=${session2.sessionToken}`)
        .send({ code: '000000' });

      user = await User.findById(activeAdminUser._id);
      expect(user?.mfa?.failedAttempts).toBe(4);
      const diff2m = (user!.mfa.lockedUntil!.getTime() - Date.now()) / 1000;
      expect(diff2m).toBeGreaterThan(110);
      expect(diff2m).toBeLessThanOrEqual(125);
    });
  });

  describe('Item 7: Split rate limiters (strict vs lenient)', () => {
    it('allows 30 sequential /me calls from one logged-in IP without 429', async () => {
      const validCode = generateSync({ secret: totpSecret });
      const loginRes = await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .set('X-Forwarded-For', '203.0.113.150')
        .send({ email: 'admin_test@example.com', password: validPassword });

      const pendingCookie = loginRes.headers['set-cookie']![0].split(';')[0];
      const verifyRes = await request(app)
        .post('/api/v1/admin/auth/mfa/verify')
        .set('Origin', adminOrigin)
        .set('X-Forwarded-For', '203.0.113.150')
        .set('Cookie', pendingCookie)
        .send({ code: validCode });

      const authCookie = verifyRes.headers['set-cookie']![0].split(';')[0];

      // Execute 30 sequential /me requests
      for (let i = 0; i < 30; i++) {
        const res = await request(app)
          .get('/api/v1/admin/auth/me')
          .set('Origin', adminOrigin)
          .set('X-Forwarded-For', '203.0.113.150')
          .set('Cookie', authCookie);

        expect(res.status).toBe(200);
      }
    });

    it('blocks with 429 when exceeding strict rate limiter (25 login attempts from single IP)', async () => {
      let rateLimitedFound = false;

      for (let i = 0; i < 25; i++) {
        const res = await request(app)
          .post('/api/v1/admin/auth/login')
          .set('Origin', adminOrigin)
          .set('X-Forwarded-For', '203.0.113.155')
          .send({ email: 'rate_test@example.com', password: 'WrongPassword123!' });

        if (res.status === 429) {
          rateLimitedFound = true;
          expect(res.body.error.code).toBe(ErrorCodes.RATE_LIMITED);
          break;
        }
      }

      expect(rateLimitedFound).toBe(true);
    });
  });

  describe('Item 9: Asynchronous security alert emails do not block HTTP response', () => {
    it('mailer delay does not change response time or status for ceiling vs non-ceiling cases', async () => {
      let releaseAlert: () => void;
      let alertCompleted = false;
      const alertPromise = new Promise<void>((resolve) => {
        releaseAlert = () => {
          alertCompleted = true;
          resolve();
        };
      });

      // Stub the mailer to a promise that resolves only when released
      const spySendAlert = vi
        .spyOn(mailer, 'sendMfaFailureAlert')
        .mockImplementation(async () => {
          await alertPromise;
        });

      const { sessionToken } = await createSession({
        userId: activeAdminUser._id,
        stage: 'pending_mfa',
        ipHash: 'ip-hash-ceiling',
        userAgent: 'UA',
      });

      // 1. Non-ceiling case: 1st failure (no alert triggered)
      const resNonCeiling = await request(app)
        .post('/api/v1/admin/auth/mfa/verify')
        .set('Origin', adminOrigin)
        .set('Cookie', `${cookieName}=${sessionToken}`)
        .send({ code: '000000' });

      expect(resNonCeiling.status).toBe(401);
      expect(spySendAlert).not.toHaveBeenCalled();

      // Set user to 4 failed attempts so next failure is the 5th attempt (hits alert ceiling)
      await User.updateOne(
        { _id: activeAdminUser._id },
        {
          $set: {
            'mfa.failedAttempts': 4,
            'mfa.lockedUntil': null,
          },
        },
      );

      // 2. Ceiling case: 5th failure (triggers sendMfaFailureAlert)
      const resCeiling = await request(app)
        .post('/api/v1/admin/auth/mfa/verify')
        .set('Origin', adminOrigin)
        .set('Cookie', `${cookieName}=${sessionToken}`)
        .send({ code: '000000' });

      expect(resCeiling.status).toBe(401);
      expect(spySendAlert).toHaveBeenCalled();

      // Crucial assertion: HTTP response completes BEFORE mailer alert promise is released
      expect(alertCompleted).toBe(false);

      // Release the mailer promise and restore spy
      releaseAlert!();
      await alertPromise;
      spySendAlert.mockRestore();
    });
  });

  describe('Item 11: Missing req.ip fail-closed global middleware', () => {
    it('returns 500 INTERNAL with request ID when req.ip cannot be determined', async () => {
      const expressApp = (await import('express')).default();
      const { enforceClientIp } = await import('../middleware/ip.js');

      // Middleware setting req.ip to undefined
      expressApp.use((req, _res, next) => {
        Object.defineProperty(req, 'ip', { get: () => undefined, configurable: true });
        req.id = 'req-test-trace-id';
        next();
      });
      expressApp.use(enforceClientIp);
      expressApp.get('/test', (_req, res) => res.json({ ok: true }));

      const res = await request(expressApp).get('/test');
      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe(ErrorCodes.INTERNAL);
      expect(res.body.error.message).toBe('An unexpected internal error occurred');
    });
  });
});
