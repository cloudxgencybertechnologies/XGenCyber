import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { rateLimit, MemoryStore, type Options as RateLimitOptions } from 'express-rate-limit';
import { ErrorCodes } from '@site/shared';
import { computeThrottleKey } from '../services/throttle.js';
import { LoginThrottle } from '../models/LoginThrottle.js';
import type { Env } from '../config/env.js';
import { getClientIp } from '../lib/clientIp.js';

export interface CustomRateLimiterOptions {
  windowMs?: number;
  limit?: number;
  message?: string;
  storeType?: 'memory' | 'redis' | 'mongo';
}

export function createRateLimiter(options?: CustomRateLimiterOptions): RequestHandler {
  const windowMs = options?.windowMs ?? 15 * 60 * 1000;
  const limit = options?.limit ?? 100;
  const message = options?.message ?? 'Too many requests, please try again later';

  const config: Partial<RateLimitOptions> = {
    windowMs,
    limit,
    standardHeaders: 'draft-6',
    legacyHeaders: false,
    ipv6Subnet: 56,
    store: new MemoryStore(),
    handler: (_req, res) => {
      res.status(429).json({
        error: { code: ErrorCodes.RATE_LIMITED, message },
      });
    },
  };

  return rateLimit(config);
}

export interface MongoIpRateLimiterOptions {
  limit?: number;
  windowMs?: number;
  message?: string;
  prefix?: 'subnet' | 'email' | 'ip' | 'ip:strict' | 'ip:lenient' | 'ip:export';
  env: Env;
}

export function createMongoIpRateLimiter(options: MongoIpRateLimiterOptions): RequestHandler {
  const windowMs = options.windowMs ?? 15 * 60 * 1000;
  const limit = options.limit ?? 20;
  const message = options.message ?? 'Too many requests from this IP. Please try again later.';
  const prefix = options.prefix ?? 'ip';
  const env = options.env;

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawIp = getClientIp(req);
      const ipKey = computeThrottleKey(prefix, rawIp, env.THROTTLE_SALT);
      const now = new Date();
      const expiresAt = new Date(now.getTime() + windowMs);

      // Simple increment with TTL expiration check in update pipeline
      const updated = await LoginThrottle.findOneAndUpdate(
        { key: ipKey },
        [
          {
            $set: {
              attempts: {
                $cond: {
                  if: { $lt: ['$expiresAt', now] },
                  then: 1,
                  else: { $add: [{ $ifNull: ['$attempts', 0] }, 1] },
                },
              },
              expiresAt: {
                $cond: {
                  if: { $lt: ['$expiresAt', now] },
                  then: expiresAt,
                  else: { $ifNull: ['$expiresAt', expiresAt] },
                },
              },
              updatedAt: now,
            },
          },
        ],
        { upsert: true, returnDocument: 'after', updatePipeline: true },
      );

      if (updated && updated.attempts > limit) {
        const lockExpiry = updated.expiresAt;
        const retryAfterSec = Math.max(1, Math.ceil((lockExpiry.getTime() - now.getTime()) / 1000));
        res.set('Retry-After', String(retryAfterSec));
        res.status(429).json({
          error: { code: ErrorCodes.RATE_LIMITED, message },
        });
        return;
      }
      next();
    } catch (err: unknown) {
      if (
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code: number }).code === 11000
      ) {
        next();
      } else {
        next(err);
      }
    }
  };
}

export function createStrictAuthRateLimiter(options: {
  limit?: number;
  windowMs?: number;
  env: Env;
}): RequestHandler {
  return createMongoIpRateLimiter({
    limit: options.limit ?? 20,
    windowMs: options.windowMs ?? 15 * 60 * 1000,
    message: 'Too many authentication attempts from this IP. Please try again later.',
    prefix: 'ip:strict',
    env: options.env,
  });
}

export function createLenientAuthRateLimiter(options: {
  limit?: number;
  windowMs?: number;
  env: Env;
}): RequestHandler {
  return createMongoIpRateLimiter({
    limit: options.limit ?? 120,
    windowMs: options.windowMs ?? 15 * 60 * 1000,
    message: 'Too many requests from this IP. Please try again later.',
    prefix: 'ip:lenient',
    env: options.env,
  });
}

export function createLoginIpRateLimiter(options: {
  limit?: number;
  windowMs?: number;
  env: Env;
}): RequestHandler {
  return createStrictAuthRateLimiter(options);
}

export function createExportRateLimiter(options: {
  limit?: number;
  windowMs?: number;
  env: Env;
}): RequestHandler {
  return createMongoIpRateLimiter({
    limit: options.limit ?? 5,
    windowMs: options.windowMs ?? 10 * 60 * 1000,
    message: 'Too many export requests from this IP. Please try again later.',
    prefix: 'ip:export',
    env: options.env,
  });
}
