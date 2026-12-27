import crypto from 'node:crypto';
import mongoose, { type Types } from 'mongoose';
import { Session, type ISession, type SessionDocument, type SessionStage } from '../models/Session.js';
import { isValidSessionToken } from '../lib/cookie.js';

export const PENDING_MFA_LIFETIME_MS = 5 * 60 * 1000; // 5 minutes
export const PENDING_ENROLLMENT_LIFETIME_MS = 10 * 60 * 1000; // 10 minutes
export const AUTHENTICATED_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
export const AUTHENTICATED_ABSOLUTE_TIMEOUT_MS = 8 * 60 * 60 * 1000; // 8 hours
export const LAST_SEEN_WRITE_INTERVAL_MS = 60 * 1000; // Throttled to 1 write per minute

export interface CreateSessionOptions {
  userId: Types.ObjectId;
  stage: SessionStage;
  ipHash: string;
  userAgent: string;
  pendingEnrollmentSecretEnc?: string | null;
  now?: Date;
}

export interface SessionResult {
  sessionToken: string;
  session: SessionDocument;
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Computes expiration timestamp based on stage and timeout limits.
 */
export function computeSessionExpiresAt(
  stage: SessionStage,
  createdAt: Date,
  now: Date = new Date(),
): Date {
  if (stage === 'pending_mfa') {
    return new Date(now.getTime() + PENDING_MFA_LIFETIME_MS);
  }
  if (stage === 'pending_enrollment') {
    return new Date(now.getTime() + PENDING_ENROLLMENT_LIFETIME_MS);
  }
  // Authenticated stage: min of idle timeout and absolute timeout
  const idleExpiry = now.getTime() + AUTHENTICATED_IDLE_TIMEOUT_MS;
  const absoluteExpiry = createdAt.getTime() + AUTHENTICATED_ABSOLUTE_TIMEOUT_MS;
  return new Date(Math.min(idleExpiry, absoluteExpiry));
}

export function computeCsrfToken(
  sessionIdHash: string,
  userId: Types.ObjectId | string,
  secret: string,
): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${sessionIdHash}:${String(userId)}`)
    .digest('base64url');
}

/**
 * Creates a new session with cryptographically secure random token and hashed storage.
 * Enforces per-user session caps (SEC-007): max 3 pending sessions, max 10 authenticated sessions.
 */
export async function createSession(options: CreateSessionOptions): Promise<SessionResult> {
  const now = options.now ?? new Date();

  // Enforce session capping:
  // 1. Pending sessions cap: max 3 per user (replace oldest)
  if (options.stage === 'pending_mfa' || options.stage === 'pending_enrollment') {
    const existingPending = await Session.find({
      userId: options.userId,
      $or: [{ stage: 'pending_mfa' }, { stage: 'pending_enrollment' }],
    }).sort({ createdAt: 1 });

    if (existingPending.length >= 3) {
      const deleteCount = existingPending.length - 2;
      const toDelete = existingPending.slice(0, deleteCount);
      await Session.deleteMany(
        mongoose.trusted({ _id: mongoose.trusted({ $in: toDelete.map((s) => s._id) }) }),
      );
    }
  }

  // 2. Authenticated sessions cap: max 10 per user (replace oldest)
  if (options.stage === 'authenticated') {
    const existingAuth = await Session.find({
      userId: options.userId,
      stage: 'authenticated',
    }).sort({ createdAt: 1 });

    if (existingAuth.length >= 10) {
      const deleteCount = existingAuth.length - 9;
      const toDelete = existingAuth.slice(0, deleteCount);
      await Session.deleteMany(
        mongoose.trusted({ _id: mongoose.trusted({ $in: toDelete.map((s) => s._id) }) }),
      );
    }
  }

  const sessionToken = crypto.randomBytes(32).toString('base64url'); // 43 characters
  const sessionIdHash = hashSessionToken(sessionToken);
  const publicId = crypto.randomUUID();
  const expiresAt = computeSessionExpiresAt(options.stage, now, now);

  const session = await Session.create({
    sessionIdHash,
    publicId,
    userId: options.userId,
    stage: options.stage,
    pendingEnrollmentSecretEnc: options.pendingEnrollmentSecretEnc ?? null,
    mfaAttempts: 0,
    ipHash: options.ipHash,
    userAgent: options.userAgent && options.userAgent.trim().length > 0 ? options.userAgent.slice(0, 500) : 'unknown',
    createdAt: now,
    lastSeenAt: now,
    expiresAt,
  });

  return { sessionToken, session };
}

/**
 * Finds a session by raw cookie token. Validates token format before hashing.
 */
export async function findSessionByToken(token: string): Promise<SessionDocument | null> {
  if (!isValidSessionToken(token)) {
    return null;
  }
  const sessionIdHash = hashSessionToken(token);
  try {
    return await Session.findOne({ sessionIdHash });
  } catch (err: unknown) {
    if (typeof err === 'object' && err !== null && 'name' in err && (err as { name: string }).name === 'CastError') {
      return null;
    }
    throw err;
  }
}

export interface ValidateSessionResult {
  valid: boolean;
  session?: SessionDocument;
  reason?: 'expired_idle' | 'expired_absolute' | 'not_found';
}

/**
 * Validates session idle & absolute timeouts, with lastSeenAt write throttled to 1/min (SEC-007).
 */
export async function validateAndTouchSession(
  session: SessionDocument,
  now: Date = new Date(),
): Promise<ValidateSessionResult> {
  // Check absolute timeout
  const sessionAgeMs = now.getTime() - session.createdAt.getTime();
  if (sessionAgeMs > AUTHENTICATED_ABSOLUTE_TIMEOUT_MS) {
    await Session.deleteOne({ _id: session._id });
    return { valid: false, reason: 'expired_absolute' };
  }

  // Check idle timeout
  const idleAgeMs = now.getTime() - session.lastSeenAt.getTime();
  const maxIdleMs =
    session.stage === 'authenticated'
      ? AUTHENTICATED_IDLE_TIMEOUT_MS
      : session.stage === 'pending_mfa'
        ? PENDING_MFA_LIFETIME_MS
        : PENDING_ENROLLMENT_LIFETIME_MS;

  if (idleAgeMs > maxIdleMs) {
    await Session.deleteOne({ _id: session._id });
    return { valid: false, reason: 'expired_idle' };
  }

  // Write throttling: only update lastSeenAt in MongoDB if at least 1 minute has elapsed
  if (idleAgeMs >= LAST_SEEN_WRITE_INTERVAL_MS && session.stage === 'authenticated') {
    const newExpiresAt = computeSessionExpiresAt(session.stage, session.createdAt, now);
    session.lastSeenAt = now;
    session.expiresAt = newExpiresAt;

    // Persist to DB asynchronously
    Session.updateOne(
      { _id: session._id },
      { $set: { lastSeenAt: now, expiresAt: newExpiresAt } },
    ).catch(() => {});
  }

  return { valid: true, session };
}

/**
 * Regenerates session id on privilege escalation or password change (SEC-007).
 */
export async function regenerateSessionToken(
  session: SessionDocument,
  now: Date = new Date(),
): Promise<string> {
  const newSessionToken = crypto.randomBytes(32).toString('base64url');
  const newSessionIdHash = hashSessionToken(newSessionToken);
  const newExpiresAt = computeSessionExpiresAt(session.stage, session.createdAt, now);

  session.sessionIdHash = newSessionIdHash;
  session.lastSeenAt = now;
  session.expiresAt = newExpiresAt;
  await session.save();

  return newSessionToken;
}

/**
 * Promotes a pending MFA/enrollment session to fully authenticated (SEC-007).
 * Regenerates session ID and enforces authenticated session cap (max 10 per user).
 */
export async function promoteSessionToAuthenticated(
  session: SessionDocument,
  now: Date = new Date(),
): Promise<string> {
  // Enforce authenticated session cap: max 10 per user (replace oldest)
  const existingAuth = await Session.find({
    userId: session.userId,
    stage: 'authenticated',
  }).sort({ createdAt: 1 });

  if (existingAuth.length >= 10) {
    const deleteCount = existingAuth.length - 9;
    const toDelete = existingAuth.slice(0, deleteCount);
    await Session.deleteMany(
      mongoose.trusted({ _id: mongoose.trusted({ $in: toDelete.map((s) => s._id) }) }),
    );
  }

  const newSessionToken = crypto.randomBytes(32).toString('base64url');
  const newSessionIdHash = hashSessionToken(newSessionToken);
  const newExpiresAt = computeSessionExpiresAt('authenticated', session.createdAt, now);

  session.sessionIdHash = newSessionIdHash;
  session.stage = 'authenticated';
  session.pendingEnrollmentSecretEnc = null;
  session.mfaAttempts = 0;
  session.lastSeenAt = now;
  session.expiresAt = newExpiresAt;
  await session.save();

  return newSessionToken;
}

export async function destroySession(sessionIdHash: string): Promise<void> {
  await Session.deleteOne({ sessionIdHash });
}

export async function revokeSessionByPublicId(
  userId: Types.ObjectId,
  publicId: string,
): Promise<boolean> {
  const result = await Session.deleteOne({ userId, publicId });
  return result.deletedCount > 0;
}

export async function revokeAllUserSessions(userId: Types.ObjectId): Promise<number> {
  const result = await Session.deleteMany({ userId });
  return result.deletedCount;
}

export async function revokeOtherUserSessions(
  userId: Types.ObjectId,
  currentSessionIdHash: string,
): Promise<number> {
  const result = await Session.deleteMany(
    mongoose.trusted({
      userId,
      sessionIdHash: mongoose.trusted({ $ne: currentSessionIdHash }),
    }),
  );
  return result.deletedCount;
}

export interface SanitizedSessionItem {
  publicId: string;
  ipHash: string;
  userAgent: string;
  createdAt: string;
  lastSeenAt: string;
  isCurrent: boolean;
}

export async function listUserSessions(
  userId: Types.ObjectId,
  currentSessionIdHash: string,
): Promise<SanitizedSessionItem[]> {
  const sessions = await Session.find({
    userId,
    stage: 'authenticated',
  })
    .sort({ lastSeenAt: -1 })
    .lean<ISession[]>();

  return sessions.map((s) => ({
    publicId: s.publicId,
    ipHash: s.ipHash,
    userAgent: s.userAgent,
    createdAt: s.createdAt.toISOString(),
    lastSeenAt: s.lastSeenAt.toISOString(),
    isCurrent: s.sessionIdHash === currentSessionIdHash,
  }));
}
