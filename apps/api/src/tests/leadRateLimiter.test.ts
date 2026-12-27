import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express, { type Express } from 'express';
import request from 'supertest';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { RateLimitCounter } from '../models/RateLimitCounter.js';
import {
  createLeadRateLimiter,
  claimLeadFingerprint,
  releaseLeadFingerprint,
  computeLeadFingerprintKey,
  LEAD_LIMIT_HOUR,
  LEAD_LIMIT_DAY,
} from '../middleware/leadRateLimiter.js';
import { mockTestEnv } from './testEnv.js';
import { ErrorCodes } from '@site/shared';
import { createPublicLeadsRouter } from '../routes/public/leads.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Milestone M5 — Persistent Lead Limits and Duplicate Detection (ITEM B)', () => {
  let dbHandle: TestDatabaseHandle;
  let testApp: Express;
  let currentTime: Date;

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    await RateLimitCounter.createIndexes();
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    await RateLimitCounter.deleteMany({});
    currentTime = new Date('2026-03-01T12:15:30.000Z');

    testApp = express();
    testApp.set('trust proxy', 1);
    testApp.use(
      createLeadRateLimiter({
        env: mockTestEnv,
        now: () => currentTime,
      }),
    );
    testApp.post('/test-lead', (_req, res) => {
      res.status(200).json({ data: { received: true } });
    });
    // Error handler for next(err)
    testApp.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      res.status(500).json({ error: { code: 'INTERNAL', message: (err as Error).message } });
    });
  });

  it('exports correct rate limit constants', () => {
    expect(LEAD_LIMIT_HOUR).toBe(5);
    expect(LEAD_LIMIT_DAY).toBe(20);
  });

  it('5 requests pass and the 6th gets 429 with a correct Retry-After (fake clock)', async () => {
    const ip = '198.51.100.1';

    for (let i = 1; i <= LEAD_LIMIT_HOUR; i++) {
      const res = await request(testApp)
        .post('/test-lead')
        .set('X-Forwarded-For', ip);
      expect(res.status).toBe(200);
      expect(res.body.data.received).toBe(true);
    }

    // 6th request -> 429
    const blockedRes = await request(testApp)
      .post('/test-lead')
      .set('X-Forwarded-For', ip);

    expect(blockedRes.status).toBe(429);
    expect(blockedRes.body.error.code).toBe(ErrorCodes.RATE_LIMITED);

    // End of hour bucket for 12:15:30 is 13:00:00 (44m30s = 2670 seconds)
    const expectedRetryAfter = 2670;
    expect(blockedRes.headers['retry-after']).toBe(String(expectedRetryAfter));
  });

  it('the day limit blocks the 21st across several hour buckets', async () => {
    const ip = '198.51.100.2';

    // 4 requests per hour for 5 hours = 20 requests in the day
    for (let hour = 0; hour < 5; hour++) {
      currentTime = new Date(`2026-03-01T${10 + hour}:10:00.000Z`);
      for (let reqCount = 0; reqCount < 4; reqCount++) {
        const res = await request(testApp)
          .post('/test-lead')
          .set('X-Forwarded-For', ip);
        expect(res.status).toBe(200);
      }
    }

    // Advance to hour 6 (15:10:00.000Z) — hour counter is clean, but day counter is at 20
    currentTime = new Date('2026-03-01T15:10:00.000Z');
    const blockedRes = await request(testApp)
      .post('/test-lead')
      .set('X-Forwarded-For', ip);

    expect(blockedRes.status).toBe(429);
    expect(blockedRes.body.error.code).toBe(ErrorCodes.RATE_LIMITED);

    // Retry-After must be positive integer to end of the day bucket (2026-03-02T00:00:00.000Z)
    const retryAfter = Number(blockedRes.headers['retry-after']);
    expect(Number.isInteger(retryAfter)).toBe(true);
    expect(retryAfter).toBeGreaterThan(0);
    // From 15:10:00 to 24:00:00 is 8 hours 50 minutes = 31800 seconds
    expect(retryAfter).toBe(31800);
  });

  it('different IPs are independent', async () => {
    const ipA = '198.51.100.10';
    const ipB = '198.51.100.20';

    // Max out IP A
    for (let i = 0; i < LEAD_LIMIT_HOUR; i++) {
      const res = await request(testApp)
        .post('/test-lead')
        .set('X-Forwarded-For', ipA);
      expect(res.status).toBe(200);
    }
    const blockedResA = await request(testApp)
      .post('/test-lead')
      .set('X-Forwarded-For', ipA);
    expect(blockedResA.status).toBe(429);

    // IP B still succeeds
    const resB = await request(testApp)
      .post('/test-lead')
      .set('X-Forwarded-For', ipB);
    expect(resB.status).toBe(200);
  });

  it('two IPv6 addresses in one /48 share a counter', async () => {
    const ip1 = '2001:db8:1::1';
    const ip2 = '2001:db8:1:ffff::99';
    const ip3 = '2001:db8:1:aaaa::55';

    // 3 requests from ip1
    for (let i = 0; i < 3; i++) {
      const res = await request(testApp)
        .post('/test-lead')
        .set('X-Forwarded-For', ip1);
      expect(res.status).toBe(200);
    }

    // 2 requests from ip2 (reaching 5 for this /48)
    for (let i = 0; i < 2; i++) {
      const res = await request(testApp)
        .post('/test-lead')
        .set('X-Forwarded-For', ip2);
      expect(res.status).toBe(200);
    }

    // 6th request from ip3 in the same /48 is blocked
    const blockedRes = await request(testApp)
      .post('/test-lead')
      .set('X-Forwarded-For', ip3);
    expect(blockedRes.status).toBe(429);
    expect(blockedRes.body.error.code).toBe(ErrorCodes.RATE_LIMITED);
  });

  it('20 parallel requests -> exactly 5 pass', async () => {
    const ip = '198.51.100.50';

    const promises = Array.from({ length: 20 }, () =>
      request(testApp)
        .post('/test-lead')
        .set('X-Forwarded-For', ip),
    );

    const responses = await Promise.all(promises);
    const passed = responses.filter((r) => r.status === 200);
    const blocked = responses.filter((r) => r.status === 429);

    expect(passed.length).toBe(5);
    expect(blocked.length).toBe(15);
  });

  it('a simulated E11000 on first insert is retried', async () => {
    const ip = '198.51.100.60';

    let called = 0;
    const realFindOneAndUpdate = RateLimitCounter.findOneAndUpdate.bind(RateLimitCounter);
    const spy = vi.spyOn(RateLimitCounter, 'findOneAndUpdate').mockImplementation((...args) => {
      called++;
      if (called === 1) {
        const err = new Error('E11000 duplicate key error');
        (err as { code: number }).code = 11000;
        throw err;
      }
      return realFindOneAndUpdate(...args);
    });

    const res = await request(testApp)
      .post('/test-lead')
      .set('X-Forwarded-For', ip);

    expect(res.status).toBe(200);
    expect(called).toBeGreaterThanOrEqual(2);
    spy.mockRestore();
  });

  it('a DB error -> next(err), not a pass', async () => {
    const ip = '198.51.100.70';

    const spy = vi.spyOn(RateLimitCounter, 'findOneAndUpdate').mockImplementation(() => {
      throw new Error('Database connection failed');
    });

    const res = await request(testApp)
      .post('/test-lead')
      .set('X-Forwarded-For', ip);

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL');
    spy.mockRestore();
  });

  it('10 parallel claimLeadFingerprint calls -> exactly one true', async () => {
    const key = computeLeadFingerprintKey('test@example.com', 'Hello world!', mockTestEnv.THROTTLE_SALT);
    const now = new Date('2026-03-01T12:00:00.000Z');

    const results = await Promise.all(
      Array.from({ length: 10 }, () => claimLeadFingerprint(key, now)),
    );

    const trueCount = results.filter((r) => r === true).length;
    const falseCount = results.filter((r) => r === false).length;

    expect(trueCount).toBe(1);
    expect(falseCount).toBe(9);
  });

  it('an expired fingerprint can be claimed again', async () => {
    const key = computeLeadFingerprintKey('claim@example.com', 'Message test', mockTestEnv.THROTTLE_SALT);
    const t0 = new Date('2026-03-01T12:00:00.000Z');

    // First claim succeeds
    const first = await claimLeadFingerprint(key, t0);
    expect(first).toBe(true);

    // Immediate second claim at t0 + 5m fails
    const t1 = new Date('2026-03-01T12:05:00.000Z');
    const second = await claimLeadFingerprint(key, t1);
    expect(second).toBe(false);

    // After 10m expiry at t0 + 11m succeeds
    const t2 = new Date('2026-03-01T12:11:00.000Z');
    const third = await claimLeadFingerprint(key, t2);
    expect(third).toBe(true);

    // releaseLeadFingerprint allows immediate reclamation
    await releaseLeadFingerprint(key);
    const fourth = await claimLeadFingerprint(key, t2);
    expect(fourth).toBe(true);
  });

  it('ITEM 3: requires env option and does not use validateEnv fallback', async () => {
    // Both files must NOT import or call validateEnv (TypeScript required, no fallback)
    const leadRateLimiterSource = await fs.promises.readFile(
      path.resolve(__dirname, '../middleware/leadRateLimiter.ts'),
      'utf8',
    );
    const leadsRouteSource = await fs.promises.readFile(
      path.resolve(__dirname, '../routes/public/leads.ts'),
      'utf8',
    );
    expect(leadRateLimiterSource).not.toContain('validateEnv');
    expect(leadsRouteSource).not.toContain('validateEnv');

    // Both accept env and construct valid handler / router
    const limiter = createLeadRateLimiter({ env: mockTestEnv });
    expect(limiter).toBeTypeOf('function');
    const router = createPublicLeadsRouter({ env: mockTestEnv });
    expect(router).toBeDefined();
  });
});
