import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { createApp } from '../app.js';
import { mockTestEnv } from './testEnv.js';
import { User, Session, LoginThrottle, AuditLog, type UserDocument } from '../models/index.js';
import * as passwordModule from '../lib/password.js';
import { hashPassword, DUMMY_ARGON2_HASH } from '../lib/password.js';
import { getSessionCookieName } from '../lib/cookie.js';
import { createSession, computeCsrfToken } from '../services/session.js';

describe('Milestone M4a — Authentication, Sessions & Security Controls (SEC-005..SEC-010)', () => {
  let dbHandle: TestDatabaseHandle;
  let app: Express;
  const cookieName = getSessionCookieName(mockTestEnv);
  const adminOrigin = mockTestEnv.ADMIN_ORIGIN;

  const validPassword = 'StrongPassword2026!#Valid';
  let activeAdminUser: UserDocument;

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    await User.createIndexes();
    await Session.createIndexes();
    await LoginThrottle.createIndexes();
    await AuditLog.createIndexes();
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    app = createApp({ env: mockTestEnv });
    await User.deleteMany({});
    await Session.deleteMany({});
    await LoginThrottle.deleteMany({});
    await dbHandle.connection.collection('auditlogs').deleteMany({});

    const passwordHash = await hashPassword(validPassword, undefined, '127.0.0.1');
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

  describe('SEC-008 — Origin Enforcement on Admin Endpoints', () => {
    it('rejects POST /admin/auth/login without Origin header with 403 Forbidden', async () => {
      const res = await request(app)
        .post('/api/v1/admin/auth/login')
        .send({ email: 'admin@example.com', password: validPassword });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('rejects POST /admin/auth/login with mismatched Origin with 403 Forbidden', async () => {
      const res = await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', 'https://attacker.com')
        .send({ email: 'admin@example.com', password: validPassword });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });
  });

  describe('SEC-005 & SEC-006 — Login, Generic Error, Lockout, and Timing Uniformity', () => {
    it('returns identical 401 error response for wrong password, non-existent email, inactive user, and unenrolled user', async () => {
      // Inactive user
      const inactiveHash = await hashPassword(validPassword, undefined, '127.0.0.1');
      await User.create({
        email: 'inactive@example.com',
        name: 'Inactive Admin',
        passwordHash: inactiveHash,
        role: 'admin',
        isActive: false,
        mfa: { enabled: true, secretEnc: 'enc', recoveryCodeHashes: [] },
        passwordChangedAt: new Date(),
      });

      // Unenrolled user
      const unenrolledHash = await hashPassword(validPassword, undefined, '127.0.0.1');
      await User.create({
        email: 'unenrolled@example.com',
        name: 'Unenrolled Admin',
        passwordHash: unenrolledHash,
        role: 'admin',
        isActive: true,
        mfa: { enabled: false, secretEnc: null, recoveryCodeHashes: [] },
        passwordChangedAt: new Date(),
      });

      const targets = [
        { email: 'admin@example.com', password: 'WrongPassword123!' },
        { email: 'nonexistent@example.com', password: validPassword },
        { email: 'inactive@example.com', password: validPassword },
        { email: 'unenrolled@example.com', password: validPassword },
      ];

      for (const target of targets) {
        const res = await request(app)
          .post('/api/v1/admin/auth/login')
          .set('Origin', adminOrigin)
          .send(target);

        expect(res.status).toBe(401);
        expect(res.body).toEqual({
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Invalid email or password',
          },
        });
      }
    });

    it('timing uniformity: execution duration is comparable between existing and non-existing accounts', async () => {
      // Assert via spy that password verifier is called for existing and unknown accounts
      const verifySpy = vi.spyOn(passwordModule, 'verifyPassword');

      await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .send({ email: 'admin@example.com', password: 'WrongPassword123!' });

      expect(verifySpy).toHaveBeenCalledTimes(1);

      verifySpy.mockClear();

      await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .send({ email: 'unknown-sample@example.com', password: 'WrongPassword123!' });

      expect(verifySpy).toHaveBeenCalledTimes(1);
      expect(verifySpy.mock.calls[0][1]).toBe(DUMMY_ARGON2_HASH);

      verifySpy.mockRestore();

      // Sample 5 iterations each
      const existingDurations: number[] = [];
      const unknownDurations: number[] = [];

      for (let i = 0; i < 5; i++) {
        await LoginThrottle.deleteMany({});
        const start1 = performance.now();
        const res1 = await request(app)
          .post('/api/v1/admin/auth/login')
          .set('Origin', adminOrigin)
          .send({ email: 'admin@example.com', password: 'WrongPassword123!' });
        existingDurations.push(performance.now() - start1);
        expect(res1.status).toBe(401);

        const start2 = performance.now();
        const res2 = await request(app)
          .post('/api/v1/admin/auth/login')
          .set('Origin', adminOrigin)
          .send({ email: `unknown-${i}@example.com`, password: 'WrongPassword123!' });
        unknownDurations.push(performance.now() - start2);
        expect(res2.status).toBe(401);
      }

      const calcMedian = (arr: number[]): number => {
        const sorted = [...arr].sort((a, b) => a - b);
        const mid = Math.floor(sorted.length / 2);
        return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
      };

      const medianExisting = calcMedian(existingDurations);
      const medianUnknown = calcMedian(unknownDurations);
      const diff = Math.abs(medianExisting - medianUnknown);
      const ratio = medianExisting / (medianUnknown || 1);

      const exceedsRatio = ratio > 3.0 || ratio < 1 / 3.0;
      const exceedsDiff = diff > 250;
      expect(exceedsRatio && exceedsDiff).toBe(false);
    });

    it('checks lockedUntil BEFORE verifying password and does not increment attempts when locked', async () => {
      // Fail 3 times to trigger lockout
      for (let i = 0; i < 3; i++) {
        const failRes = await request(app)
          .post('/api/v1/admin/auth/login')
          .set('Origin', adminOrigin)
          .send({ email: 'admin@example.com', password: 'WrongPassword123!' });
        expect(failRes.status).toBe(401);
      }

      const throttleBefore = await LoginThrottle.findOne({ attempts: 3 });
      expect(throttleBefore).not.toBeNull();
      expect(throttleBefore?.lockedUntil).toBeDefined();

      const verifySpy = vi.spyOn(passwordModule, 'verifyPassword');

      // Next attempt: must be rejected with 429 immediately without running password hash
      const lockedRes = await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .send({ email: 'admin@example.com', password: validPassword });

      expect(lockedRes.status).toBe(429);
      expect(lockedRes.body.error.code).toBe('RATE_LIMITED');
      expect(verifySpy).not.toHaveBeenCalled();

      verifySpy.mockRestore();

      // Attempts must NOT have incremented
      const throttleAfter = await LoginThrottle.findOne({ attempts: 3 });
      expect(throttleAfter).not.toBeNull();
    });

    it('state isolation regression: runs the same login lockout scenario twice in a row and gets identical results', async () => {
      for (const iteration of [1, 2]) {
        // Reset state for this iteration
        await LoginThrottle.deleteMany({});
        app = createApp({ env: mockTestEnv });

        // Step 1: 3 wrong passwords trigger lockout with 401
        for (let i = 0; i < 3; i++) {
          const res = await request(app)
            .post('/api/v1/admin/auth/login')
            .set('Origin', adminOrigin)
            .send({ email: 'admin@example.com', password: 'WrongPassword123!' });
          expect(res.status, `Iteration ${iteration} attempt ${i + 1} status`).toBe(401);
        }

        // Step 2: 4th attempt must receive 429 RATE_LIMITED
        const lockedRes = await request(app)
          .post('/api/v1/admin/auth/login')
          .set('Origin', adminOrigin)
          .send({ email: 'admin@example.com', password: validPassword });

        expect(lockedRes.status, `Iteration ${iteration} locked status`).toBe(429);
        expect(lockedRes.body.error.code).toBe('RATE_LIMITED');
      }
    });

    it('successful login clears throttle and returns stage pending_mfa with cookie', async () => {
      // Record 1 failure first
      await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .send({ email: 'admin@example.com', password: 'WrongPassword123!' });

      expect(await LoginThrottle.countDocuments()).toBeGreaterThan(0);

      const successRes = await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .send({ email: 'admin@example.com', password: validPassword });

      expect(successRes.status).toBe(200);
      expect(successRes.body).toEqual({ stage: 'pending_mfa' });

      // Session cookie is set
      const cookies = successRes.headers['set-cookie'] as unknown as string[];
      expect(cookies).toBeDefined();
      expect(cookies.some((c) => c.includes(`${cookieName}=`))).toBe(true);

      // Pending session created in DB
      const sessionDoc = await Session.findOne({ userId: activeAdminUser._id });
      expect(sessionDoc).not.toBeNull();
      expect(sessionDoc?.stage).toBe('pending_mfa');
    });
  });

  describe('SEC-007 & SEC-020 — Session Resolver, Me, and Deactivation Enforcement', () => {
    it('verifies user isActive on every request: deactivated user has session destroyed and returns 401', async () => {
      // Create authenticated session
      const { sessionToken, session } = await createSession({
        userId: activeAdminUser._id,
        stage: 'authenticated',
        ipHash: 'ip-hash',
        userAgent: 'Browser/1.0',
      });

      // 1. Valid request to /me succeeds
      const validRes = await request(app)
        .get('/api/v1/admin/auth/me')
        .set('Cookie', `${cookieName}=${sessionToken}`);

      expect(validRes.status).toBe(200);
      expect(validRes.body.email).toBe('admin@example.com');

      // 2. Deactivate user in DB
      activeAdminUser.isActive = false;
      await activeAdminUser.save();

      // 3. Next request fails with 401 and session is deleted from DB
      const deactRes = await request(app)
        .get('/api/v1/admin/auth/me')
        .set('Cookie', `${cookieName}=${sessionToken}`);

      expect(deactRes.status).toBe(401);
      expect(await Session.findById(session._id)).toBeNull();
    });

    it('pending_mfa session cannot access authenticated endpoints', async () => {
      const { sessionToken } = await createSession({
        userId: activeAdminUser._id,
        stage: 'pending_mfa',
        ipHash: 'ip-hash',
        userAgent: 'Browser/1.0',
      });

      const res = await request(app)
        .get('/api/v1/admin/auth/me')
        .set('Cookie', `${cookieName}=${sessionToken}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('MFA_REQUIRED');
    });
  });

  describe('SEC-008 — Session-bound CSRF Token Verification', () => {
    it('allows state-changing requests with valid CSRF token and rejects invalid/missing tokens', async () => {
      const { sessionToken, session } = await createSession({
        userId: activeAdminUser._id,
        stage: 'authenticated',
        ipHash: 'ip-hash',
        userAgent: 'Browser/1.0',
      });

      // Retrieve CSRF token
      const csrfRes = await request(app)
        .get('/api/v1/admin/auth/csrf')
        .set('Cookie', `${cookieName}=${sessionToken}`);

      expect(csrfRes.status).toBe(200);
      const csrfToken = csrfRes.body.csrfToken;
      const expectedCsrfToken = computeCsrfToken(session.sessionIdHash, activeAdminUser._id, mockTestEnv.SESSION_SECRET);
      expect(csrfToken).toBe(expectedCsrfToken);

      // Attempt change-password without CSRF token -> 403
      const noCsrfRes = await request(app)
        .post('/api/v1/admin/auth/change-password')
        .set('Origin', adminOrigin)
        .set('Cookie', `${cookieName}=${sessionToken}`)
        .send({ currentPassword: validPassword, newPassword: 'NewValidPassword2026!#Strong' });

      expect(noCsrfRes.status).toBe(403);
      expect(noCsrfRes.body.error.code).toBe('CSRF_INVALID');

      // Attempt with mismatched CSRF token -> 403
      const wrongCsrfRes = await request(app)
        .post('/api/v1/admin/auth/change-password')
        .set('Origin', adminOrigin)
        .set('Cookie', `${cookieName}=${sessionToken}`)
        .set('X-CSRF-Token', 'wrong-csrf-token-1234')
        .send({ currentPassword: validPassword, newPassword: 'NewValidPassword2026!#Strong' });

      expect(wrongCsrfRes.status).toBe(403);
      expect(wrongCsrfRes.body.error.code).toBe('CSRF_INVALID');
    });
  });

  describe('SEC-009 & SEC-010 — Password Change, Re-auth Failure Limits & Session Invalidation', () => {
    it('destroys session after 3 consecutive wrong currentPassword attempts', async () => {
      const { sessionToken, session } = await createSession({
        userId: activeAdminUser._id,
        stage: 'authenticated',
        ipHash: 'ip-hash',
        userAgent: 'Browser/1.0',
      });

      const csrfToken = computeCsrfToken(session.sessionIdHash, activeAdminUser._id, mockTestEnv.SESSION_SECRET);

      // Fail 1 & 2 -> 400 INVALID_CURRENT_PASSWORD
      for (let i = 0; i < 2; i++) {
        const res = await request(app)
          .post('/api/v1/admin/auth/change-password')
          .set('Origin', adminOrigin)
          .set('Cookie', `${cookieName}=${sessionToken}`)
          .set('X-CSRF-Token', csrfToken)
          .send({ currentPassword: 'WrongPassword123!', newPassword: 'NewValidPassword2026!#Strong' });

        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('INVALID_CURRENT_PASSWORD');
      }

      // Fail 3 -> 401 REAUTH_LIMIT_EXCEEDED and session destroyed
      const fail3Res = await request(app)
        .post('/api/v1/admin/auth/change-password')
        .set('Origin', adminOrigin)
        .set('Cookie', `${cookieName}=${sessionToken}`)
        .set('X-CSRF-Token', csrfToken)
        .send({ currentPassword: 'WrongPassword123!', newPassword: 'NewValidPassword2026!#Strong' });

      expect(fail3Res.status).toBe(401);
      expect(fail3Res.body.error.code).toBe('REAUTH_LIMIT_EXCEEDED');
      expect(await Session.findById(session._id)).toBeNull();
    });

    it('successful password change invalidates all other sessions and regenerates current session token', async () => {
      const { sessionToken: currentToken, session: currentSession } = await createSession({
        userId: activeAdminUser._id,
        stage: 'authenticated',
        ipHash: 'ip-hash',
        userAgent: 'CurrentBrowser',
      });

      const { sessionToken: otherToken, session: otherSession } = await createSession({
        userId: activeAdminUser._id,
        stage: 'authenticated',
        ipHash: 'ip-hash',
        userAgent: 'OtherDevice',
      });

      const currentCsrf = computeCsrfToken(currentSession.sessionIdHash, activeAdminUser._id, mockTestEnv.SESSION_SECRET);
      const newPassword = 'NewValidPassword2026!#Changed';
      const changeRes = await request(app)
        .post('/api/v1/admin/auth/change-password')
        .set('Origin', adminOrigin)
        .set('Cookie', `${cookieName}=${currentToken}`)
        .set('X-CSRF-Token', currentCsrf)
        .send({ currentPassword: validPassword, newPassword });

      expect(changeRes.status).toBe(200);
      expect(changeRes.body.success).toBe(true);

      // Other session was deleted
      expect(await Session.findById(otherSession._id)).toBeNull();

      // Current session token was regenerated
      const cookies = changeRes.headers['set-cookie'] as unknown as string[];
      expect(cookies).toBeDefined();
      const newCookieStr = cookies.find((c) => c.includes(`${cookieName}=`));
      expect(newCookieStr).not.toContain(currentToken);

      // Old currentToken no longer works
      const oldCheck = await request(app)
        .get('/api/v1/admin/auth/me')
        .set('Cookie', `${cookieName}=${currentToken}`);
      expect(oldCheck.status).toBe(401);

      // OtherToken no longer works
      const otherCheck = await request(app)
        .get('/api/v1/admin/auth/me')
        .set('Cookie', `${cookieName}=${otherToken}`);
      expect(otherCheck.status).toBe(401);
    });
  });

  describe('Session Management & Logout (SEC-007)', () => {
    it('lists active sessions with publicId and isCurrent flag', async () => {
      const { sessionToken, session } = await createSession({
        userId: activeAdminUser._id,
        stage: 'authenticated',
        ipHash: 'ip-hash',
        userAgent: 'Browser 1',
      });

      const res = await request(app)
        .get('/api/v1/admin/auth/sessions')
        .set('Cookie', `${cookieName}=${sessionToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.sessions)).toBe(true);
      expect(res.body.sessions.length).toBe(1);
      expect(res.body.sessions[0].publicId).toBe(session.publicId);
      expect(res.body.sessions[0].isCurrent).toBe(true);
    });

    it('revokes an individual session by publicId', async () => {
      const { sessionToken: currentToken, session: currentSession } = await createSession({
        userId: activeAdminUser._id,
        stage: 'authenticated',
        ipHash: 'ip-hash',
        userAgent: 'Browser 1',
      });

      const { session: otherSession } = await createSession({
        userId: activeAdminUser._id,
        stage: 'authenticated',
        ipHash: 'ip-hash',
        userAgent: 'Browser 2',
      });

      const currentCsrf = computeCsrfToken(currentSession.sessionIdHash, activeAdminUser._id, mockTestEnv.SESSION_SECRET);
      const revokeRes = await request(app)
        .delete(`/api/v1/admin/auth/sessions/${otherSession.publicId}`)
        .set('Origin', adminOrigin)
        .set('Cookie', `${cookieName}=${currentToken}`)
        .set('X-CSRF-Token', currentCsrf);

      expect(revokeRes.status).toBe(200);
      expect(revokeRes.body).toEqual({ success: true, loggedOut: false });

      // Other session destroyed
      expect(await Session.findById(otherSession._id)).toBeNull();
      // Current session still valid
      expect(await Session.findById(currentSession._id)).not.toBeNull();
    });

    it('logout destroys session and clears cookie', async () => {
      const { sessionToken, session } = await createSession({
        userId: activeAdminUser._id,
        stage: 'authenticated',
        ipHash: 'ip-hash',
        userAgent: 'Browser 1',
      });

      const logoutRes = await request(app)
        .post('/api/v1/admin/auth/logout')
        .set('Origin', adminOrigin)
        .set('Cookie', `${cookieName}=${sessionToken}`);

      expect(logoutRes.status).toBe(200);
      expect(logoutRes.body.success).toBe(true);
      expect(await Session.findById(session._id)).toBeNull();

      // Set-Cookie clears cookie
      const cookies = logoutRes.headers['set-cookie'] as unknown as string[];
      expect(cookies.some((c) => c.includes(`${cookieName}=;`))).toBe(true);
    });
  });
});
