import crypto from 'node:crypto';
import type { RequestHandler } from 'express';
import mongoose from 'mongoose';
import { ErrorCodes } from '@site/shared';
import type { Env } from '../config/env.js';
import { getClientIp } from '../lib/clientIp.js';
import { getIpIdentity } from '../lib/ipIdentity.js';
import { RateLimitCounter } from '../models/RateLimitCounter.js';

export const LEAD_LIMIT_HOUR = 5;
export const LEAD_LIMIT_DAY = 20;

export interface LeadRateLimiterOptions {
  env: Env;
  now?: () => Date;
  hourLimit?: number;
  dayLimit?: number;
}

function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    ((err as { code: unknown }).code === 11000 || String((err as { code: unknown }).code) === '11000')
  );
}

export async function incrementWindow(key: string, expiresAt: Date): Promise<number> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const doc = await RateLimitCounter.findOneAndUpdate(
        { key },
        { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
        { upsert: true, returnDocument: 'after' },
      ).lean();
      if (!doc) throw new Error('counter update returned no document');
      return doc.count;
    } catch (err) {
      if (isDuplicateKeyError(err) && attempt < 2) continue; // concurrent first insert: retry
      throw err;
    }
  }
  throw new Error('unreachable');
}

export function computeLeadFingerprintKey(email: string, message: string, salt: string): string {
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedMessage = message.trim().replace(/\s+/g, ' ').toLowerCase();
  return crypto
    .createHmac('sha256', salt)
    .update(`lead|dup|${normalizedEmail}|${normalizedMessage}`)
    .digest('hex');
}

export async function claimLeadFingerprint(key: string, now: Date): Promise<boolean> {
  await RateLimitCounter.deleteOne({ key, expiresAt: mongoose.trusted({ $lte: now }) });
  try {
    const res = await RateLimitCounter.updateOne(
      { key },
      { $setOnInsert: { count: 1, expiresAt: new Date(now.getTime() + 10 * 60 * 1000) } },
      { upsert: true },
    );
    return res.upsertedCount === 1;
  } catch (err) {
    if (isDuplicateKeyError(err)) return false;
    throw err;
  }
}

export async function releaseLeadFingerprint(key: string): Promise<void> {
  await RateLimitCounter.deleteOne({ key });
}

export function createLeadRateLimiter(options: LeadRateLimiterOptions): RequestHandler {
  return async (req, res, next) => {
    try {
      const env = options.env;
      const now = options?.now ? options.now() : new Date();
      const rawIp = getClientIp(req);
      const ipId = getIpIdentity(rawIp);

      const hourLimit = options?.hourLimit ?? LEAD_LIMIT_HOUR;
      const dayLimit = options?.dayLimit ?? LEAD_LIMIT_DAY;

      const hourBucket = Math.floor(now.getTime() / (3600 * 1000));
      const hourExpiresAt = new Date((hourBucket + 1) * 3600 * 1000);
      const hourKey = crypto
        .createHmac('sha256', env.THROTTLE_SALT)
        .update(`lead|h|${hourBucket}|${ipId}`)
        .digest('hex');

      const hourCount = await incrementWindow(hourKey, hourExpiresAt);
      if (hourCount > hourLimit) {
        const retryAfterHour = Math.max(1, Math.ceil((hourExpiresAt.getTime() - now.getTime()) / 1000));
        res.set('Retry-After', String(retryAfterHour));
        res.status(429).json({
          error: {
            code: ErrorCodes.RATE_LIMITED,
            message: 'Too many requests, please try again later',
          },
        });
        return;
      }

      const dayBucket = Math.floor(now.getTime() / (86400 * 1000));
      const dayExpiresAt = new Date((dayBucket + 1) * 86400 * 1000);
      const dayKey = crypto
        .createHmac('sha256', env.THROTTLE_SALT)
        .update(`lead|d|${dayBucket}|${ipId}`)
        .digest('hex');

      const dayCount = await incrementWindow(dayKey, dayExpiresAt);
      if (dayCount > dayLimit) {
        const retryAfterDay = Math.max(1, Math.ceil((dayExpiresAt.getTime() - now.getTime()) / 1000));
        res.set('Retry-After', String(retryAfterDay));
        res.status(429).json({
          error: {
            code: ErrorCodes.RATE_LIMITED,
            message: 'Too many requests, please try again later',
          },
        });
        return;
      }

      next();
    } catch (err: unknown) {
      next(err);
    }
  };
}
