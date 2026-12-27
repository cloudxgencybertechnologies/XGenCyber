import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { LoginThrottle, type ILoginThrottle } from '../models/LoginThrottle.js';
import { normalizeIp } from '../lib/crypto.js';
import { getIpIdentity } from '../lib/ipIdentity.js';

export function getIpSubnet(rawIp: string): string {
  const ip = normalizeIp(rawIp);
  if (ip.includes('.')) {
    // IPv4: /24 subnet (first 3 octets)
    const parts = ip.split('.');
    return `${parts.slice(0, 3).join('.')}.0/24`;
  }
  if (ip.includes(':')) {
    // IPv6: /48 prefix via getIpIdentity (D10)
    return getIpIdentity(rawIp);
  }
  return ip;
}

export function computeThrottleKey(
  prefix: 'subnet' | 'email' | 'ip' | 'ip:strict' | 'ip:lenient' | 'ip:export',
  identifier: string,
  salt: string,
): string {
  if (!salt || salt.length < 32) {
    throw new Error('THROTTLE_SALT must be at least 32 characters');
  }
  const hmac = crypto.createHmac('sha256', salt).update(identifier).digest('hex');
  return `${prefix}:${hmac}`;
}

export interface LockoutCheckResult {
  locked: boolean;
  lockedUntil?: Date;
}

/**
 * Checks lockedUntil BEFORE password verification (Correction 1, SEC-006).
 */
export async function checkLockout(key: string, now: Date = new Date()): Promise<LockoutCheckResult> {
  const doc = await LoginThrottle.findOne({ key }).lean<ILoginThrottle | null>();
  if (doc?.lockedUntil && doc.lockedUntil > now) {
    return { locked: true, lockedUntil: doc.lockedUntil };
  }
  return { locked: false };
}

export interface FailedAttemptResult {
  attempts: number;
  lockedUntil: Date | null;
  isFirstFailure: boolean;
  didTransitionToLocked: boolean;
}

/**
 * Atomically increments attempts ONLY on authentication failure via pipeline update.
 * Computes lock duration directly from atomic attempts result.
 * Retries on concurrent upsert duplicate-key errors (E11000).
 */
export async function recordFailedAttempt(
  key: string,
  now: Date = new Date(),
  emailHash?: string | null,
  maxRetries = 3,
): Promise<FailedAttemptResult> {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      // Fetch prior doc to know if lockout transitioned or if this was the first failure
      const prior = await LoginThrottle.findOne({ key }).lean<ILoginThrottle | null>();
      const priorLocked = !!(prior?.lockedUntil && prior.lockedUntil > now);

      const isIpKey = key.startsWith('ip:');
      const lockThreshold = isIpKey ? 20 : 3;

      const updated = await LoginThrottle.findOneAndUpdate(
        { key },
        [
          {
            $set: {
              attempts: { $add: [{ $ifNull: ['$attempts', 0] }, 1] },
              emailHash: emailHash ?? { $ifNull: ['$emailHash', null] },
              updatedAt: now,
              createdAt: { $ifNull: ['$createdAt', now] },
              expiresAt: new Date(now.getTime() + 60 * 60 * 1000), // 1h TTL cleanup
            },
          },
          {
            $set: {
              lockedUntil: {
                $cond: {
                  if: {
                    $and: [
                      { $gte: ['$attempts', lockThreshold] },
                      {
                        $or: [
                          { $eq: [{ $type: '$lockedUntil' }, 'missing'] },
                          { $eq: ['$lockedUntil', null] },
                          { $lte: ['$lockedUntil', now] },
                        ],
                      },
                    ],
                  },
                  then: isIpKey
                    ? new Date(now.getTime() + 15 * 60 * 1000)
                    : {
                        $switch: {
                          branches: [
                            { case: { $eq: ['$attempts', 3] }, then: new Date(now.getTime() + 1 * 60 * 1000) },
                            { case: { $eq: ['$attempts', 4] }, then: new Date(now.getTime() + 2 * 60 * 1000) },
                            { case: { $eq: ['$attempts', 5] }, then: new Date(now.getTime() + 4 * 60 * 1000) },
                            { case: { $eq: ['$attempts', 6] }, then: new Date(now.getTime() + 8 * 60 * 1000) },
                          ],
                          default: new Date(now.getTime() + 15 * 60 * 1000),
                        },
                      },
                  else: '$lockedUntil',
                },
              },
            },
          },
        ],
        { upsert: true, returnDocument: 'after', updatePipeline: true },
      ).lean<ILoginThrottle | null>();

      if (!updated) {
        throw new Error('Failed to update login throttle document');
      }

      const currentLocked = !!(updated.lockedUntil && updated.lockedUntil > now);
      const didTransitionToLocked =
        currentLocked &&
        (updated.attempts === lockThreshold ||
          (!priorLocked && prior?.lockedUntil != null && prior.lockedUntil <= now));
      const isFirstFailure = updated.attempts === 1;

      return {
        attempts: updated.attempts,
        lockedUntil: updated.lockedUntil ?? null,
        isFirstFailure,
        didTransitionToLocked,
      };
    } catch (err: unknown) {
      const isDuplicateKey =
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code: number }).code === 11000;

      if (isDuplicateKey && attempt < maxRetries - 1) {
        // Concurrent upsert collision; retry
        continue;
      }
      throw err;
    }
  }

  throw new Error('Failed to record failed attempt after max retries');
}

/**
 * Resets throttle counters for a key upon successful authentication.
 */
export async function clearThrottle(key: string): Promise<void> {
  await LoginThrottle.deleteOne({ key });
}

/**
 * Resets all throttle records associated with an emailHash.
 */
export async function clearThrottlesForEmail(emailHash: string): Promise<number> {
  const result = await LoginThrottle.deleteMany({ emailHash });
  return result.deletedCount;
}

/**
 * Records a failed attempt for an email across all IPs and checks the 10 failures/hr alert ceiling (SEC-006, SEC-011).
 * Deduplicates alert email to at most 1 per hour per email.
 */
export async function recordEmailFailureAndCheckCeiling(
  emailKey: string,
  opts: { now?: Date; accountIsActive: boolean },
  maxRetries = 3,
): Promise<{ ceilingReached: boolean; alertTriggered: boolean }> {
  const now = opts.now ?? new Date();
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const updated = await LoginThrottle.findOneAndUpdate(
        { key: emailKey },
        [
          {
            $set: {
              attempts: { $add: [{ $ifNull: ['$attempts', 0] }, 1] },
              updatedAt: now,
              createdAt: { $ifNull: ['$createdAt', now] },
              expiresAt: new Date(now.getTime() + 60 * 60 * 1000), // 1h TTL
            },
          },
        ],
        { upsert: true, returnDocument: 'after', updatePipeline: true },
      ).lean<ILoginThrottle | null>();

      if (!updated) return { ceilingReached: false, alertTriggered: false };

      const ceilingReached = updated.attempts >= 10;
      let alertTriggered = false;

      if (ceilingReached && opts.accountIsActive) {
        const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
        // Conditional update: set lastAlertSentAt only if never sent or sent > 1h ago
        const alertDoc = await LoginThrottle.findOneAndUpdate(
          {
            key: emailKey,
            $or: [
              { lastAlertSentAt: null },
              { lastAlertSentAt: mongoose.trusted({ $exists: false }) },
              { lastAlertSentAt: mongoose.trusted({ $lte: oneHourAgo }) },
            ],
          },
          {
            $set: { lastAlertSentAt: now },
          },
          { returnDocument: 'after' },
        );

        if (alertDoc) {
          alertTriggered = true;
        }
      }

      return { ceilingReached, alertTriggered };
    } catch (err: unknown) {
      const isDuplicateKey =
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code: number }).code === 11000;

      if (isDuplicateKey && attempt < maxRetries - 1) {
        continue;
      }
      throw err;
    }
  }

  return { ceilingReached: false, alertTriggered: false };
}
