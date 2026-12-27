import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Types } from 'mongoose';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { Session } from '../models/Session.js';
import {
  createSession,
  findSessionByToken,
  validateAndTouchSession,
  regenerateSessionToken,
  promoteSessionToAuthenticated,
  revokeSessionByPublicId,
  revokeAllUserSessions,
  revokeOtherUserSessions,
  listUserSessions,
  computeSessionExpiresAt,
  computeCsrfToken,
  PENDING_MFA_LIFETIME_MS,
  PENDING_ENROLLMENT_LIFETIME_MS,
  AUTHENTICATED_IDLE_TIMEOUT_MS,
  AUTHENTICATED_ABSOLUTE_TIMEOUT_MS,
} from '../services/session.js';
import { isValidSessionToken } from '../lib/cookie.js';

describe('Milestone M4a — Custom Session Store & Timers (SEC-007)', () => {
  let dbHandle: TestDatabaseHandle;

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    await Session.createIndexes();
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    await Session.deleteMany({});
  });

  it('generates 43-character base64url tokens and stores sha256 hashes', async () => {
    const userId = new Types.ObjectId();
    const { sessionToken, session } = await createSession({
      userId,
      stage: 'pending_mfa',
      ipHash: 'ip-hash-test',
      userAgent: 'TestBrowser/1.0',
    });

    expect(isValidSessionToken(sessionToken)).toBe(true);
    expect(sessionToken.length).toBe(43);
    expect(session.sessionIdHash).not.toBe(sessionToken);
    expect(session.publicId).toBeDefined();
    expect(session.stage).toBe('pending_mfa');

    // Resolves correctly from DB via raw token
    const found = await findSessionByToken(sessionToken);
    expect(found).not.toBeNull();
    expect(found?._id.toString()).toBe(session._id.toString());
  });

  it('rejects malformed session token formats before DB lookup', async () => {
    expect(await findSessionByToken('')).toBeNull();
    expect(await findSessionByToken('too-short')).toBeNull();
    expect(await findSessionByToken('a'.repeat(42))).toBeNull();
    expect(await findSessionByToken('a'.repeat(44))).toBeNull();
    expect(await findSessionByToken('invalid$characters$in$token$with$43chars!!')).toBeNull();
  });

  it('computes correct lifetimes: 5m pending_mfa, 10m pending_enrollment, 30m/8h authenticated', () => {
    const t0 = new Date('2026-10-06T12:00:00Z');

    const mfaExpiry = computeSessionExpiresAt('pending_mfa', t0, t0);
    expect(mfaExpiry.getTime() - t0.getTime()).toBe(PENDING_MFA_LIFETIME_MS);

    const enrollExpiry = computeSessionExpiresAt('pending_enrollment', t0, t0);
    expect(enrollExpiry.getTime() - t0.getTime()).toBe(PENDING_ENROLLMENT_LIFETIME_MS);

    const authIdleExpiry = computeSessionExpiresAt('authenticated', t0, t0);
    expect(authIdleExpiry.getTime() - t0.getTime()).toBe(AUTHENTICATED_IDLE_TIMEOUT_MS);

    // After 7h50m (nearing absolute timeout of 8h), idle timeout caps at absolute timeout
    const tNearAbs = new Date(t0.getTime() + 7 * 60 * 60 * 1000 + 50 * 60 * 1000); // 7h50m
    const cappedExpiry = computeSessionExpiresAt('authenticated', t0, tNearAbs);
    // Remaining time is 10 min, not 30 min
    expect(cappedExpiry.getTime() - t0.getTime()).toBe(AUTHENTICATED_ABSOLUTE_TIMEOUT_MS);
  });

  it('enforces 30-minute idle and 8-hour absolute timeouts', async () => {
    const userId = new Types.ObjectId();
    const t0 = new Date('2026-10-06T12:00:00Z');

    const { session } = await createSession({
      userId,
      stage: 'authenticated',
      ipHash: 'ip-hash',
      userAgent: 'Agent',
      now: t0,
    });

    // 1. Within idle timeout (10 min later) -> valid
    const tValid = new Date(t0.getTime() + 10 * 60 * 1000);
    const validCheck = await validateAndTouchSession(session, tValid);
    expect(validCheck.valid).toBe(true);

    // 2. Idle timeout exceeded (31 min later without activity since tValid) -> expired_idle
    const tIdleExpired = new Date(tValid.getTime() + 31 * 60 * 1000);
    const idleCheck = await validateAndTouchSession(session, tIdleExpired);
    expect(idleCheck.valid).toBe(false);
    expect(idleCheck.reason).toBe('expired_idle');

    // Document removed from DB
    expect(await Session.findById(session._id)).toBeNull();

    // 3. Absolute timeout exceeded (8h + 1s later despite frequent activity)
    const { session: session2 } = await createSession({
      userId,
      stage: 'authenticated',
      ipHash: 'ip-hash',
      userAgent: 'Agent',
      now: t0,
    });
    session2.lastSeenAt = new Date(t0.getTime() + 7 * 60 * 60 * 1000 + 59 * 60 * 1000); // active 1 min ago
    const tAbsExpired = new Date(t0.getTime() + 8 * 60 * 60 * 1000 + 1000);
    const absCheck = await validateAndTouchSession(session2, tAbsExpired);
    expect(absCheck.valid).toBe(false);
    expect(absCheck.reason).toBe('expired_absolute');
    expect(await Session.findById(session2._id)).toBeNull();
  });

  it('throttles lastSeenAt database writes to at most once per minute while enforcing idle timeout', async () => {
    const userId = new Types.ObjectId();
    const t0 = new Date('2026-10-06T12:00:00Z');

    const { session } = await createSession({
      userId,
      stage: 'authenticated',
      ipHash: 'ip-hash',
      userAgent: 'Agent',
      now: t0,
    });

    // Request at t0 + 20s (less than 1 minute)
    const t20s = new Date(t0.getTime() + 20 * 1000);
    await validateAndTouchSession(session, t20s);
    // In-memory session lastSeenAt is unchanged because write is throttled
    expect(session.lastSeenAt.toISOString()).toBe(t0.toISOString());

    // Request at t0 + 65s (more than 1 minute)
    const t65s = new Date(t0.getTime() + 65 * 1000);
    await validateAndTouchSession(session, t65s);
    expect(session.lastSeenAt.toISOString()).toBe(t65s.toISOString());
  });

  it('regenerates session token on promotion to authenticated and on password change', async () => {
    const userId = new Types.ObjectId();
    const { sessionToken, session } = await createSession({
      userId,
      stage: 'pending_mfa',
      ipHash: 'ip-hash',
      userAgent: 'Agent',
    });

    const oldHash = session.sessionIdHash;
    const testSecret = 'test-secret-at-least-32-chars-long-12345';
    const oldCsrf = computeCsrfToken(oldHash, userId, testSecret);

    // Promote to authenticated
    const promotedToken = await promoteSessionToAuthenticated(session);
    expect(promotedToken).not.toBe(sessionToken);
    expect(session.stage).toBe('authenticated');
    expect(session.sessionIdHash).not.toBe(oldHash);

    // Derived CSRF token changes because sessionIdHash changed
    const promotedCsrf = computeCsrfToken(session.sessionIdHash, userId, testSecret);
    expect(promotedCsrf).not.toBe(oldCsrf);

    // Rotating secret produces different CSRF token
    const rotatedSecretCsrf = computeCsrfToken(session.sessionIdHash, userId, 'different-secret-for-rotation-testing');
    expect(rotatedSecretCsrf).not.toBe(promotedCsrf);

    // Old token no longer works
    expect(await findSessionByToken(sessionToken)).toBeNull();
    // New token works
    expect(await findSessionByToken(promotedToken)).not.toBeNull();

    // Regenerate token (e.g. on password change)
    const regenToken = await regenerateSessionToken(session);
    expect(regenToken).not.toBe(promotedToken);
    expect(await findSessionByToken(promotedToken)).toBeNull();
    expect(await findSessionByToken(regenToken)).not.toBeNull();
  });

  it('enforces session capping: max 3 pending sessions per user (replaces oldest)', async () => {
    const userId = new Types.ObjectId();

    // Create 3 pending sessions
    const p1 = await createSession({ userId, stage: 'pending_mfa', ipHash: 'h1', userAgent: 'u1' });
    const p2 = await createSession({ userId, stage: 'pending_mfa', ipHash: 'h2', userAgent: 'u2' });
    const p3 = await createSession({ userId, stage: 'pending_mfa', ipHash: 'h3', userAgent: 'u3' });

    let pendingList = await Session.find({ userId, stage: 'pending_mfa' });
    expect(pendingList.length).toBe(3);

    // Create 4th pending session -> oldest (p1) is replaced
    const p4 = await createSession({ userId, stage: 'pending_mfa', ipHash: 'h4', userAgent: 'u4' });

    pendingList = await Session.find({ userId, stage: 'pending_mfa' });
    expect(pendingList.length).toBe(3);
    expect(await Session.findById(p1.session._id)).toBeNull();
    expect(await Session.findById(p2.session._id)).not.toBeNull();
    expect(await Session.findById(p3.session._id)).not.toBeNull();
    expect(await Session.findById(p4.session._id)).not.toBeNull();
  });

  it('enforces session capping: max 10 authenticated sessions per user (replaces oldest)', async () => {
    const userId = new Types.ObjectId();

    const createdSessions = [];
    // Create 10 authenticated sessions
    for (let i = 0; i < 10; i++) {
      const s = await createSession({ userId, stage: 'authenticated', ipHash: `h${i}`, userAgent: `u${i}` });
      createdSessions.push(s);
    }

    let authList = await Session.find({ userId, stage: 'authenticated' });
    expect(authList.length).toBe(10);

    // Promote an 11th session from pending_mfa
    const pending = await createSession({ userId, stage: 'pending_mfa', ipHash: 'h-pending', userAgent: 'u-pending' });
    await promoteSessionToAuthenticated(pending.session);

    authList = await Session.find({ userId, stage: 'authenticated' });
    expect(authList.length).toBe(10);
    // Oldest authenticated session (createdSessions[0]) was deleted
    expect(await Session.findById(createdSessions[0].session._id)).toBeNull();
    expect(await Session.findById(createdSessions[9].session._id)).not.toBeNull();
    expect(await Session.findById(pending.session._id)).not.toBeNull();
  });

  it('lists active sessions and revokes sessions individually or in bulk', async () => {
    const userId = new Types.ObjectId();
    const otherUserId = new Types.ObjectId();

    const s1 = await createSession({ userId, stage: 'authenticated', ipHash: 'ip1', userAgent: 'Browser1' });
    const s2 = await createSession({ userId, stage: 'authenticated', ipHash: 'ip2', userAgent: 'Browser2' });
    const s3 = await createSession({ userId: otherUserId, stage: 'authenticated', ipHash: 'ip3', userAgent: 'Browser3' });

    // List user sessions
    const list = await listUserSessions(userId, s1.session.sessionIdHash);
    expect(list.length).toBe(2);
    expect(list.find((s) => s.publicId === s1.session.publicId)?.isCurrent).toBe(true);
    expect(list.find((s) => s.publicId === s2.session.publicId)?.isCurrent).toBe(false);

    // Revoke other user sessions
    const revokedOthers = await revokeOtherUserSessions(userId, s1.session.sessionIdHash);
    expect(revokedOthers).toBe(1);

    expect(await findSessionByToken(s2.sessionToken)).toBeNull();
    expect(await findSessionByToken(s1.sessionToken)).not.toBeNull();
    expect(await findSessionByToken(s3.sessionToken)).not.toBeNull();

    // Revoke by public ID
    const revokedById = await revokeSessionByPublicId(userId, s1.session.publicId);
    expect(revokedById).toBe(true);
    expect(await findSessionByToken(s1.sessionToken)).toBeNull();

    // Revoke all
    await revokeAllUserSessions(otherUserId);
    expect(await findSessionByToken(s3.sessionToken)).toBeNull();
  });
});
