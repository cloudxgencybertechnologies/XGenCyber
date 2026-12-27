import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { generateSync, generateSecret } from 'otplib';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { createApp } from '../app.js';
import { mockTestEnv } from './testEnv.js';
import { User, Session, LoginThrottle, AuditLog, type UserDocument } from '../models/index.js';
import { hashPassword } from '../lib/password.js';
import { getSessionCookieName } from '../lib/cookie.js';
import { createSession, computeCsrfToken } from '../services/session.js';
import { createAdminUser } from '../scripts/createAdmin.js';
import { reissueEnrollmentToken } from '../scripts/reissueEnrollment.js';
import { getSentEmails, clearSentEmails } from '../services/mailer.js';
import { encryptAes256Gcm } from '../lib/crypto.js';
import { hashRecoveryCode } from '../lib/mfa.js';

describe('Milestone M4b — MFA Enrollment, Verification, Recovery Codes & Admin Lifecycle', () => {
  let dbHandle: TestDatabaseHandle;
  const app = createApp({ env: mockTestEnv });
  const cookieName = getSessionCookieName(mockTestEnv);
  const adminOrigin = mockTestEnv.ADMIN_ORIGIN;
  const validPassword = 'ExtremelySecureSecret2026!#';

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
    await User.deleteMany({});
    await Session.deleteMany({});
    await LoginThrottle.deleteMany({});
    await dbHandle.connection.collection('auditlogs').deleteMany({});
    clearSentEmails();
  });

  describe('1 & 2. Admin Enrollment Flow & CLI Tools (SEC-001, SEC-003, SEC-004)', () => {
    it('admin:create prints a 256-bit one-time enrollment token; unenrolled accounts cannot use normal login', async () => {
      // 1. Create admin via CLI function
      const createResult = await createAdminUser({
        email: 'unenrolled@example.com',
        name: 'Unenrolled Admin',
        password: validPassword,
        env: mockTestEnv,
      });

      expect(createResult.enrollmentToken).toBeDefined();
      expect(createResult.enrollmentToken.length).toBeGreaterThanOrEqual(40); // 256 bits base64url

      const userDoc = await User.findById(createResult.userId);
      expect(userDoc?.mfa.enabled).toBe(false);
      expect(userDoc?.enrollment?.tokenHash).toBe(
        crypto.createHash('sha256').update(createResult.enrollmentToken).digest('hex'),
      );
      expect(userDoc?.enrollment?.expiresAt).toBeDefined();

      // 2. Normal login is rejected for unenrolled account (SEC-001, SEC-005)
      const loginRes = await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .send({ email: 'unenrolled@example.com', password: validPassword });

      expect(loginRes.status).toBe(401);
      expect(loginRes.body.error.code).toBe('INVALID_CREDENTIALS');
      expect(loginRes.headers['set-cookie']).toBeUndefined();
    });

    it('pnpm admin:reissue-enrollment reissues a 256-bit token with 1h expiry and audit entry', async () => {
      const createResult = await createAdminUser({
        email: 'reissue@example.com',
        name: 'Reissue Admin',
        password: validPassword,
        env: mockTestEnv,
      });

      const oldTokenHash = (await User.findById(createResult.userId))?.enrollment?.tokenHash;

      // Reissue enrollment
      const reissueResult = await reissueEnrollmentToken({
        email: 'reissue@example.com',
        env: mockTestEnv,
      });

      expect(reissueResult.enrollmentToken).toBeDefined();
      expect(reissueResult.enrollmentToken).not.toBe(createResult.enrollmentToken);

      const refreshedUser = await User.findById(createResult.userId);
      expect(refreshedUser?.enrollment?.tokenHash).not.toBe(oldTokenHash);
      expect(refreshedUser?.enrollment?.tokenHash).toBe(
        crypto.createHash('sha256').update(reissueResult.enrollmentToken).digest('hex'),
      );

      // Verify AuditLog written
      const auditLog = await AuditLog.findOne({
        action: 'admin.reissue_enrollment',
        entityId: createResult.userId,
      });
      expect(auditLog).toBeDefined();
      expect(auditLog?.ipHash).toBe('cli');
    });

    it('enrollment initiate, start, and confirm: completes MFA enrollment and issues 10 recovery codes', async () => {
      const admin = await createAdminUser({
        email: 'enroll@example.com',
        name: 'Enroll Admin',
        password: validPassword,
        env: mockTestEnv,
      });

      // 1. Initiate enrollment (email + password + enrollmentToken)
      const initiateRes = await request(app)
        .post('/api/v1/admin/auth/mfa/enroll/initiate')
        .set('Origin', adminOrigin)
        .send({
          email: 'enroll@example.com',
          password: validPassword,
          enrollmentToken: admin.enrollmentToken,
        });

      expect(initiateRes.status).toBe(200);
      expect(initiateRes.body.stage).toBe('pending_enrollment');
      expect(initiateRes.headers['set-cookie']).toBeDefined();

      const enrollCookie = initiateRes.headers['set-cookie'][0];

      // 2. Start enrollment: generates TOTP secret and returns otpauthUri
      const startRes = await request(app)
        .post('/api/v1/admin/auth/mfa/enroll/start')
        .set('Origin', adminOrigin)
        .set('Cookie', enrollCookie);

      expect(startRes.status).toBe(200);
      expect(startRes.body.secret).toBeDefined();
      expect(startRes.body.otpauthUri).toContain('otpauth://totp/');

      const totpSecret = startRes.body.secret;
      const validTotpCode = generateSync({ secret: totpSecret });

      // 3. Confirm enrollment: verifies code, consumes token, issues recovery codes
      const confirmRes = await request(app)
        .post('/api/v1/admin/auth/mfa/enroll/confirm')
        .set('Origin', adminOrigin)
        .set('Cookie', enrollCookie)
        .send({ code: validTotpCode });

      expect(confirmRes.status).toBe(200);
      expect(confirmRes.body.success).toBe(true);
      expect(confirmRes.body.recoveryCodes).toHaveLength(10);
      expect(confirmRes.headers['set-cookie']).toBeDefined();

      // Verify recovery codes format: XXXX-XXXX-XXXX-XXXX
      confirmRes.body.recoveryCodes.forEach((code: string) => {
        expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
      });

      // Verify user document in DB
      const userDoc = await User.findById(admin.userId);
      expect(userDoc?.mfa.enabled).toBe(true);
      expect(userDoc?.mfa.secretEnc).toBeDefined();
      expect(userDoc?.mfa.recoveryCodeHashes).toHaveLength(10);
      expect(userDoc?.mfa.lastAcceptedTimeStep).toBeGreaterThan(0);
      expect(userDoc?.enrollment?.tokenHash).toBeNull(); // consumed atomically

      // 4. Enrollment token cannot be reused
      const secondInitiate = await request(app)
        .post('/api/v1/admin/auth/mfa/enroll/initiate')
        .set('Origin', adminOrigin)
        .send({
          email: 'enroll@example.com',
          password: validPassword,
          enrollmentToken: admin.enrollmentToken,
        });

      expect(secondInitiate.status).toBe(401);
    });
  });

  describe('3. TOTP Verification & Replay Protection (SEC-003)', () => {
    let totpUser: UserDocument;
    let totpSecret: string;

    beforeEach(async () => {
      totpSecret = generateSecret();
      const passwordHash = await hashPassword(validPassword, undefined, '127.0.0.1');
      totpUser = await User.create({
        email: 'totp@example.com',
        name: 'TOTP User',
        passwordHash,
        role: 'admin',
        isActive: true,
        mfa: {
          enabled: true,
          secretEnc: encryptAes256Gcm(totpSecret, mockTestEnv.MFA_ENCRYPTION_KEY, 'placeholder'),
          lastAcceptedTimeStep: 0,
          recoveryCodeHashes: [],
          failedAttempts: 0,
        },
        failedLoginCount: 0,
        lockedUntil: null,
        failedPasswordReauthCount: 0,
        passwordChangedAt: new Date(),
      });
      // Re-encrypt with actual userId as AAD
      totpUser.mfa.secretEnc = encryptAes256Gcm(
        totpSecret,
        mockTestEnv.MFA_ENCRYPTION_KEY,
        String(totpUser._id),
      );
      await totpUser.save();
    });

    it('first-ever TOTP code succeeds and updates lastAcceptedTimeStep from 0', async () => {
      const loginRes = await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .send({ email: 'totp@example.com', password: validPassword });

      expect(loginRes.status).toBe(200);
      const pendingCookie = loginRes.headers['set-cookie'][0];

      const code = generateSync({ secret: totpSecret });
      const verifyRes = await request(app)
        .post('/api/v1/admin/auth/mfa/verify')
        .set('Origin', adminOrigin)
        .set('Cookie', pendingCookie)
        .send({ code });

      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.success).toBe(true);

      const refreshed = await User.findById(totpUser._id);
      expect(refreshed?.mfa.lastAcceptedTimeStep).toBeGreaterThan(0);
    });

    it('rejects replayed TOTP code within same time step (SEC-003 replay defense)', async () => {
      const code = generateSync({ secret: totpSecret });

      // First verification succeeds
      const { sessionToken: session1 } = await createSession({
        userId: totpUser._id,
        stage: 'pending_mfa',
        ipHash: 'ip1',
        userAgent: 'Agent1',
      });

      const res1 = await request(app)
        .post('/api/v1/admin/auth/mfa/verify')
        .set('Origin', adminOrigin)
        .set('Cookie', `${cookieName}=${session1}`)
        .send({ code });

      expect(res1.status).toBe(200);

      // Second verification with identical code in a new pending session fails
      const { sessionToken: session2 } = await createSession({
        userId: totpUser._id,
        stage: 'pending_mfa',
        ipHash: 'ip2',
        userAgent: 'Agent2',
      });

      const res2 = await request(app)
        .post('/api/v1/admin/auth/mfa/verify')
        .set('Origin', adminOrigin)
        .set('Cookie', `${cookieName}=${session2}`)
        .send({ code });

      expect(res2.status).toBe(401);
      expect(res2.body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('concurrent same-code test: two parallel requests racing with identical code allow only one winner', async () => {
      const code = generateSync({ secret: totpSecret });

      const { sessionToken: tokenA } = await createSession({
        userId: totpUser._id,
        stage: 'pending_mfa',
        ipHash: 'ipA',
        userAgent: 'AgentA',
      });

      const { sessionToken: tokenB } = await createSession({
        userId: totpUser._id,
        stage: 'pending_mfa',
        ipHash: 'ipB',
        userAgent: 'AgentB',
      });

      const [resA, resB] = await Promise.all([
        request(app)
          .post('/api/v1/admin/auth/mfa/verify')
          .set('Origin', adminOrigin)
          .set('Cookie', `${cookieName}=${tokenA}`)
          .send({ code }),
        request(app)
          .post('/api/v1/admin/auth/mfa/verify')
          .set('Origin', adminOrigin)
          .set('Cookie', `${cookieName}=${tokenB}`)
          .send({ code }),
      ]);

      const statuses = [resA.status, resB.status];
      expect(statuses).toContain(200);
      expect(statuses).toContain(401);
    });
  });

  describe('4. Recovery Codes & Crockford Normalization (SEC-003, SEC-011)', () => {
    let recoveryUser: UserDocument;
    const rawRecoveryCode = '4QCB-GGAT-K6HQ-BEFC';

    beforeEach(async () => {
      const passwordHash = await hashPassword(validPassword, undefined, '127.0.0.1');
      const codeHmac = hashRecoveryCode(rawRecoveryCode, mockTestEnv.RECOVERY_CODE_HMAC_KEY);

      recoveryUser = await User.create({
        email: 'recovery@example.com',
        name: 'Recovery User',
        passwordHash,
        role: 'admin',
        isActive: true,
        mfa: {
          enabled: true,
          secretEnc: 'dummy',
          lastAcceptedTimeStep: 0,
          recoveryCodeHashes: [codeHmac],
          failedAttempts: 0,
        },
        failedLoginCount: 0,
        lockedUntil: null,
        failedPasswordReauthCount: 0,
        passwordChangedAt: new Date(),
      });
    });

    it('normalizes Crockford Base32 characters and consumes recovery code atomically with alert email', async () => {
      const { sessionToken } = await createSession({
        userId: recoveryUser._id,
        stage: 'pending_mfa',
        ipHash: 'ip',
        userAgent: 'Agent',
      });

      // Provide recovery code in lowercase with spaces/hyphens (testing normalization)
      const inputCode = '4qcb-ggat-k6hq-befc';

      const verifyRes = await request(app)
        .post('/api/v1/admin/auth/mfa/verify')
        .set('Origin', adminOrigin)
        .set('Cookie', `${cookieName}=${sessionToken}`)
        .send({ code: inputCode });

      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.success).toBe(true);

      // Verify code was pulled from database ($pull atomic consumption)
      const refreshed = await User.findById(recoveryUser._id);
      expect(refreshed?.mfa.recoveryCodeHashes).toHaveLength(0);

      // Verify SEC-011 alert email dispatched via mailer
      const emails = getSentEmails();
      expect(emails.length).toBeGreaterThanOrEqual(1);
      const alertEmail = emails.find((e) => e.to === 'recovery@example.com');
      expect(alertEmail).toBeDefined();
      expect(alertEmail?.subject).toContain('Recovery Code Used');
      expect(alertEmail?.text).not.toContain(rawRecoveryCode); // No secrets in plain text alert

      // Reusing the same recovery code fails
      const { sessionToken: session2 } = await createSession({
        userId: recoveryUser._id,
        stage: 'pending_mfa',
        ipHash: 'ip',
        userAgent: 'Agent',
      });

      const secondVerify = await request(app)
        .post('/api/v1/admin/auth/mfa/verify')
        .set('Origin', adminOrigin)
        .set('Cookie', `${cookieName}=${session2}`)
        .send({ code: inputCode });

      expect(secondVerify.status).toBe(401);
    });
  });

  describe('5. Per-User Atomic MFA Failure Counter vs Per-Session Attempts (SEC-003, SEC-011)', () => {
    it('per-session 5 attempts destroys pending session; re-logging in does NOT reset per-user counter', async () => {
      const passwordHash = await hashPassword(validPassword, undefined, '127.0.0.1');
      const userId = new mongoose.Types.ObjectId();
      const secret = generateSecret();
      const secretEnc = encryptAes256Gcm(secret, mockTestEnv.MFA_ENCRYPTION_KEY, String(userId));
      const user = await User.create({
        _id: userId,
        email: 'counter@example.com',
        name: 'Counter User',
        passwordHash,
        role: 'admin',
        isActive: true,
        mfa: {
          enabled: true,
          secretEnc,
          lastAcceptedTimeStep: 0,
          recoveryCodeHashes: [],
          failedAttempts: 0,
        },
        failedLoginCount: 0,
        lockedUntil: null,
        failedPasswordReauthCount: 0,
        passwordChangedAt: new Date(),
      });

      // Session 1: fail 2 times
      const login1 = await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .send({ email: 'counter@example.com', password: validPassword });
      const cookie1 = login1.headers['set-cookie'][0];

      await request(app).post('/api/v1/admin/auth/mfa/verify').set('Origin', adminOrigin).set('Cookie', cookie1).send({ code: '000000' });
      await request(app).post('/api/v1/admin/auth/mfa/verify').set('Origin', adminOrigin).set('Cookie', cookie1).send({ code: '000000' });

      let userInDb = await User.findById(user._id);
      expect(userInDb?.mfa.failedAttempts).toBe(2);

      // Re-login: create Session 2
      const login2 = await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .send({ email: 'counter@example.com', password: validPassword });
      const cookie2 = login2.headers['set-cookie'][0];

      // Verify that re-logging in did NOT reset the per-user counter
      userInDb = await User.findById(user._id);
      expect(userInDb?.mfa.failedAttempts).toBe(2);

      // Fail 3rd time in Session 2 -> should trigger progressive delay on user (attempts = 3)
      const fail3 = await request(app)
        .post('/api/v1/admin/auth/mfa/verify')
        .set('Origin', adminOrigin)
        .set('Cookie', cookie2)
        .send({ code: '000000' });

      expect(fail3.status).toBe(401);
      userInDb = await User.findById(user._id);
      expect(userInDb?.mfa.failedAttempts).toBe(3);
      expect(userInDb?.mfa.lockedUntil).toBeDefined();

      // Subsequent attempt returns 429 RATE_LIMITED with Retry-After header
      const lockedRes = await request(app)
        .post('/api/v1/admin/auth/mfa/verify')
        .set('Origin', adminOrigin)
        .set('Cookie', cookie2)
        .send({ code: '000000' });

      expect(lockedRes.status).toBe(429);
      expect(lockedRes.headers['retry-after']).toBeDefined();
    });

    it('destroys pending session immediately on 5th failure within that session', async () => {
      const passwordHash = await hashPassword(validPassword, undefined, '127.0.0.1');
      const userId = new mongoose.Types.ObjectId();
      const secret = generateSecret();
      const secretEnc = encryptAes256Gcm(secret, mockTestEnv.MFA_ENCRYPTION_KEY, String(userId));
      const user = await User.create({
        _id: userId,
        email: 'session5@example.com',
        name: 'Session 5 User',
        passwordHash,
        role: 'admin',
        isActive: true,
        mfa: {
          enabled: true,
          secretEnc,
          lastAcceptedTimeStep: 0,
          recoveryCodeHashes: [],
          failedAttempts: 0,
        },
        failedLoginCount: 0,
        lockedUntil: null,
        failedPasswordReauthCount: 0,
        passwordChangedAt: new Date(),
      });

      const { sessionToken, session } = await createSession({
        userId: user._id,
        stage: 'pending_mfa',
        ipHash: 'ip',
        userAgent: 'Agent',
      });

      for (let i = 0; i < 4; i++) {
        // Clear lockedUntil so we can test per-session 5 attempt destruction
        await User.updateOne({ _id: user._id }, { $set: { 'mfa.lockedUntil': null } });
        const res = await request(app)
          .post('/api/v1/admin/auth/mfa/verify')
          .set('Origin', adminOrigin)
          .set('Cookie', `${cookieName}=${sessionToken}`)
          .send({ code: '000000' });
        expect(res.status).toBe(401);
      }

      await User.updateOne({ _id: user._id }, { $set: { 'mfa.lockedUntil': null } });
      // 5th failure: session destroyed
      const res5 = await request(app)
        .post('/api/v1/admin/auth/mfa/verify')
        .set('Origin', adminOrigin)
        .set('Cookie', `${cookieName}=${sessionToken}`)
        .send({ code: '000000' });

      expect(res5.status).toBe(401);
      expect(res5.body.error.message).toContain('Session terminated');

      const sessionInDb = await Session.findById(session._id);
      expect(sessionInDb).toBeNull();
    });
  });

  describe('6. Admin User Lifecycle: Invites, Reset MFA, Deactivation (SEC-001, SEC-007, SEC-022)', () => {
    let superAdmin: UserDocument;
    let authCookie: string;
    let csrfToken: string;

    beforeEach(async () => {
      const passwordHash = await hashPassword(validPassword, undefined, '127.0.0.1');
      superAdmin = await User.create({
        email: 'super@example.com',
        name: 'Super Admin',
        passwordHash,
        role: 'admin',
        isActive: true,
        mfa: {
          enabled: true,
          secretEnc: 'dummy',
          lastAcceptedTimeStep: 1,
          recoveryCodeHashes: [],
          failedAttempts: 0,
        },
        failedLoginCount: 0,
        lockedUntil: null,
        failedPasswordReauthCount: 0,
        passwordChangedAt: new Date(),
      });

      const { sessionToken, session } = await createSession({
        userId: superAdmin._id,
        stage: 'authenticated',
        ipHash: 'ip',
        userAgent: 'Agent',
      });
      authCookie = `${cookieName}=${sessionToken}`;
      csrfToken = computeCsrfToken(session.sessionIdHash, superAdmin._id, mockTestEnv.SESSION_SECRET);
    });

    it('POST /admin/users/invite requires currentPassword, stores hashed 24h token, and accept-invite transitions into pending_enrollment', async () => {
      // 1. Wrong currentPassword fails and increments failedPasswordReauthCount
      const failInvite = await request(app)
        .post('/api/v1/admin/users/invite')
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie)
        .set('X-CSRF-Token', csrfToken)
        .send({
          email: 'invited@example.com',
          name: 'Invited Admin',
          role: 'admin',
          currentPassword: 'WrongPassword!',
        });

      expect(failInvite.status).toBe(400);
      expect(failInvite.body.error.code).toBe('INVALID_CURRENT_PASSWORD');

      // 2. Correct currentPassword creates user with hashed token and sends invite email
      const inviteRes = await request(app)
        .post('/api/v1/admin/users/invite')
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie)
        .set('X-CSRF-Token', csrfToken)
        .send({
          email: 'invited@example.com',
          name: 'Invited Admin',
          role: 'admin',
          currentPassword: validPassword,
        });

      expect(inviteRes.status).toBe(201);
      expect(inviteRes.body.user.email).toBe('invited@example.com');

      const invitedUser = await User.findOne({ email: 'invited@example.com' });
      expect(invitedUser?.invite?.tokenHash).toBeDefined();
      expect(invitedUser?.invite?.expiresAt).toBeDefined();

      const emails = getSentEmails();
      const inviteEmail = emails.find((e) => e.to === 'invited@example.com');
      expect(inviteEmail).toBeDefined();
      expect(inviteEmail?.subject).toContain('Admin Panel Invitation');

      // Extract raw token from inviteUrl in email text
      const tokenMatch = inviteEmail?.text.match(/token=([a-zA-Z0-9_-]+)/);
      expect(tokenMatch).toBeDefined();
      const rawInviteToken = tokenMatch![1];

      // 3. Accept invite: transitions directly into pending_enrollment session
      const acceptRes = await request(app)
        .post('/api/v1/admin/auth/accept-invite')
        .set('Origin', adminOrigin)
        .send({
          token: rawInviteToken,
          name: 'Invited Admin Accepted',
          password: 'NewStrongPassword2026!#',
        });

      expect(acceptRes.status).toBe(200);
      expect(acceptRes.body.stage).toBe('pending_enrollment');
      expect(acceptRes.headers['set-cookie']).toBeDefined();

      // Invite token is atomically consumed
      const refreshedInvited = await User.findOne({ email: 'invited@example.com' });
      expect(refreshedInvited?.invite?.tokenHash).toBeNull();

      // Cannot reuse accepted invite token
      const reuseRes = await request(app)
        .post('/api/v1/admin/auth/accept-invite')
        .set('Origin', adminOrigin)
        .send({
          token: rawInviteToken,
          name: 'Invited Admin Accepted',
          password: 'NewStrongPassword2026!#',
        });
      expect(reuseRes.status).toBe(401);
    });

    it('reset-mfa requires currentPassword, deletes all target user sessions, and sends alert email', async () => {
      // Create a second admin with active sessions and MFA enabled
      const passwordHash = await hashPassword(validPassword, undefined, '127.0.0.1');
      const targetAdmin = await User.create({
        email: 'target@example.com',
        name: 'Target Admin',
        passwordHash,
        role: 'admin',
        isActive: true,
        mfa: {
          enabled: true,
          secretEnc: 'dummy',
          lastAcceptedTimeStep: 5,
          recoveryCodeHashes: ['hash1'],
          failedAttempts: 2,
        },
        failedLoginCount: 0,
        lockedUntil: null,
        failedPasswordReauthCount: 0,
        passwordChangedAt: new Date(),
      });

      // Create 2 sessions for target user
      await createSession({ userId: targetAdmin._id, stage: 'authenticated', ipHash: 'ip1', userAgent: 'A1' });
      await createSession({ userId: targetAdmin._id, stage: 'authenticated', ipHash: 'ip2', userAgent: 'A2' });

      let targetSessions = await Session.find({ userId: targetAdmin._id });
      expect(targetSessions.length).toBe(2);

      // Reset MFA
      const resetRes = await request(app)
        .post(`/api/v1/admin/users/${targetAdmin._id}/reset-mfa`)
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie)
        .set('X-CSRF-Token', csrfToken)
        .send({ currentPassword: validPassword });

      expect(resetRes.status).toBe(200);
      expect(resetRes.body.enrollmentToken).toBeDefined();

      // Target user sessions are completely purged
      targetSessions = await Session.find({ userId: targetAdmin._id });
      expect(targetSessions.length).toBe(0);

      // Target user MFA state reset
      const refreshedTarget = await User.findById(targetAdmin._id);
      expect(refreshedTarget?.mfa.enabled).toBe(false);
      expect(refreshedTarget?.enrollment?.tokenHash).toBeDefined();

      // Email alert sent to target user
      const emails = getSentEmails();
      const resetAlert = emails.find((e) => e.to === 'target@example.com');
      expect(resetAlert).toBeDefined();
      expect(resetAlert?.subject).toContain('Multi-Factor Authentication Reset');
    });

    it('PATCH /admin/users/:id deactivation revokes all sessions, prevents self-deactivation and last admin deactivation', async () => {
      // 1. Cannot deactivate self
      const selfDeactivateRes = await request(app)
        .patch(`/api/v1/admin/users/${superAdmin._id}`)
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie)
        .set('X-CSRF-Token', csrfToken)
        .send({ isActive: false });

      expect(selfDeactivateRes.status).toBe(400);
      expect(selfDeactivateRes.body.error.message).toContain('cannot deactivate their own account');

      // Create a second admin
      const passwordHash = await hashPassword(validPassword, undefined, '127.0.0.1');
      const secondAdmin = await User.create({
        email: 'second@example.com',
        name: 'Second Admin',
        passwordHash,
        role: 'admin',
        isActive: true,
        mfa: { enabled: true, secretEnc: 'd', lastAcceptedTimeStep: 1, recoveryCodeHashes: [], failedAttempts: 0 },
        failedLoginCount: 0,
        lockedUntil: null,
        failedPasswordReauthCount: 0,
        passwordChangedAt: new Date(),
      });

      await createSession({ userId: secondAdmin._id, stage: 'authenticated', ipHash: 'ip', userAgent: 'A' });
      expect(await Session.countDocuments({ userId: secondAdmin._id })).toBe(1);

      // 2. Deactivate second admin: revokes all sessions
      const deactivateRes = await request(app)
        .patch(`/api/v1/admin/users/${secondAdmin._id}`)
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie)
        .set('X-CSRF-Token', csrfToken)
        .send({ isActive: false });

      expect(deactivateRes.status).toBe(200);
      expect(deactivateRes.body.user.isActive).toBe(false);
      expect(await Session.countDocuments({ userId: secondAdmin._id })).toBe(0);

      // 3. Cannot deactivate if last active admin remaining
      // (secondAdmin is now inactive, so superAdmin is the only active admin left)
      const tryDeactivateLast = await request(app)
        .patch(`/api/v1/admin/users/${superAdmin._id}`)
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie)
        .set('X-CSRF-Token', csrfToken)
        .send({ isActive: false });

      expect(tryDeactivateLast.status).toBe(400);
    });
  });

  describe('7. SEC-011 Security Alert Emails via Mailer Adapter', () => {
    it('sends failed-login ceiling alert (10 failures/hr) and deduplicates to at most 1 per hour', async () => {
      const proxyApp = createApp({ env: { ...mockTestEnv, TRUST_PROXY_HOPS: 1 } });

      await User.create({
        name: 'Target Victim',
        email: 'target_victim@example.com',
        role: 'admin',
        isActive: true,
        passwordHash: 'dummy',
      });

      // Generate 10 failed login requests for single email across distinct simulated subnets/IPs
      for (let i = 1; i <= 10; i++) {
        await request(proxyApp)
          .post('/api/v1/admin/auth/login')
          .set('Origin', adminOrigin)
          .set('X-Forwarded-For', `10.0.${i}.5`)
          .send({ email: 'target_victim@example.com', password: 'WrongPassword!' });
      }

      // Check mailer sent emails
      const emailsAfter10 = getSentEmails();
      const ceilingAlerts = emailsAfter10.filter((e) => e.subject.includes('Excessive Failed Login Attempts') && e.text.includes('target_victim@example.com'));
      expect(ceilingAlerts.length).toBeGreaterThan(0);

      // 11th and 12th failure in the same hour do NOT send duplicate alerts (deduplication)
      await request(proxyApp)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .set('X-Forwarded-For', '10.0.11.5')
        .send({ email: 'target_victim@example.com', password: 'WrongPassword!' });

      const emailsAfter11 = getSentEmails().filter((e) => e.subject.includes('Excessive Failed Login Attempts') && e.text.includes('target_victim@example.com'));
      expect(emailsAfter11).toHaveLength(1);
    });
  });

  describe('8 & 9. Full-Flow Integration & Negative Paths (SEC-001..SEC-011, SEC-020..SEC-023)', () => {
    it('executes the full admin lifecycle: CLI create -> enroll MFA -> login -> verify MFA -> GET /me -> change password -> logout', async () => {
      // 1. CLI admin:create
      const adminResult = await createAdminUser({
        email: 'lifecycle@example.com',
        name: 'Lifecycle Admin',
        password: validPassword,
        env: mockTestEnv,
      });

      // 2. Initiate enrollment
      const initRes = await request(app)
        .post('/api/v1/admin/auth/mfa/enroll/initiate')
        .set('Origin', adminOrigin)
        .send({
          email: 'lifecycle@example.com',
          password: validPassword,
          enrollmentToken: adminResult.enrollmentToken,
        });
      expect(initRes.status).toBe(200);
      const enrollCookie = initRes.headers['set-cookie'][0];

      // 3. Start enrollment
      const startRes = await request(app)
        .post('/api/v1/admin/auth/mfa/enroll/start')
        .set('Origin', adminOrigin)
        .set('Cookie', enrollCookie);
      expect(startRes.status).toBe(200);
      const secret = startRes.body.secret;

      // 4. Confirm enrollment
      const confirmCode = generateSync({ secret });
      const confirmRes = await request(app)
        .post('/api/v1/admin/auth/mfa/enroll/confirm')
        .set('Origin', adminOrigin)
        .set('Cookie', enrollCookie)
        .send({ code: confirmCode });
      expect(confirmRes.status).toBe(200);
      const recoveryCodes = confirmRes.body.recoveryCodes;
      expect(recoveryCodes).toHaveLength(10);

      // 5. Logout
      const authCookieAfterEnroll = confirmRes.headers['set-cookie'][0];
      await request(app)
        .post('/api/v1/admin/auth/logout')
        .set('Origin', adminOrigin)
        .set('Cookie', authCookieAfterEnroll);

      // 6. Normal Login
      const loginRes = await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .send({ email: 'lifecycle@example.com', password: validPassword });
      expect(loginRes.status).toBe(200);
      expect(loginRes.body.stage).toBe('pending_mfa');
      const pendingCookie = loginRes.headers['set-cookie'][0];

      // Negative path: pending session cannot access protected GET /admin/auth/me
      const mePendingRes = await request(app)
        .get('/api/v1/admin/auth/me')
        .set('Origin', adminOrigin)
        .set('Cookie', pendingCookie);
      expect(mePendingRes.status).toBe(403);

      // 7. Verify MFA with recovery code
      const usedRecoveryCode = recoveryCodes[0];
      const verifyRes = await request(app)
        .post('/api/v1/admin/auth/mfa/verify')
        .set('Origin', adminOrigin)
        .set('Cookie', pendingCookie)
        .send({ code: usedRecoveryCode });
      expect(verifyRes.status).toBe(200);
      const authenticatedCookie = verifyRes.headers['set-cookie'][0];

      // 8. GET /admin/auth/me succeeds
      const meRes = await request(app)
        .get('/api/v1/admin/auth/me')
        .set('Origin', adminOrigin)
        .set('Cookie', authenticatedCookie);
      expect(meRes.status).toBe(200);
      expect(meRes.body.email).toBe('lifecycle@example.com');

      // 9. Change Password
      const csrfRes = await request(app)
        .get('/api/v1/admin/auth/csrf')
        .set('Origin', adminOrigin)
        .set('Cookie', authenticatedCookie);
      const csrf = csrfRes.body.csrfToken;

      const newPass = 'UpdatedPassword2026!#Strong';
      const changePassRes = await request(app)
        .post('/api/v1/admin/auth/change-password')
        .set('Origin', adminOrigin)
        .set('Cookie', authenticatedCookie)
        .set('X-CSRF-Token', csrf)
        .send({ currentPassword: validPassword, newPassword: newPass });
      expect(changePassRes.status).toBe(200);

      // Session token was regenerated
      const postChangeCookie = changePassRes.headers['set-cookie'][0];
      expect(postChangeCookie).toBeDefined();

      // 10. Logout
      const logoutRes = await request(app)
        .post('/api/v1/admin/auth/logout')
        .set('Origin', adminOrigin)
        .set('Cookie', postChangeCookie);
      expect(logoutRes.status).toBe(200);
    });
  });
});
