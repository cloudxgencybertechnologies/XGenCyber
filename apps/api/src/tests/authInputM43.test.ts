import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { createApp } from '../app.js';
import { mockTestEnv } from './testEnv.js';
import { User, Session, LoginThrottle } from '../models/index.js';
import { ErrorCodes } from '@site/shared';
import * as passwordModule from '../lib/password.js';
import { DUMMY_ARGON2_HASH } from '../lib/password.js';

describe('ITEM B - Login input handling without Zod issue codes', () => {
  let dbHandle: TestDatabaseHandle;
  const testEnv = { ...mockTestEnv, TRUST_PROXY_HOPS: 1 };
  const app = createApp({ env: testEnv });
  const adminOrigin = testEnv.ADMIN_ORIGIN;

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
    await User.deleteMany({});
    await Session.deleteMany({});
    await LoginThrottle.deleteMany({});
  });

  it('malformed email string returns identical status and body to an unknown email', async () => {
    const unknownRes = await request(app)
      .post('/api/v1/admin/auth/login')
      .set('Origin', adminOrigin)
      .set('Content-Type', 'application/json')
      .send({ email: 'unknown@example.com', password: 'SomeValidPassword123!' });

    expect(unknownRes.status).toBe(401);
    expect(unknownRes.body).toEqual({
      error: {
        code: ErrorCodes.INVALID_CREDENTIALS,
        message: 'Invalid email or password',
      },
    });

    const malformedRes = await request(app)
      .post('/api/v1/admin/auth/login')
      .set('Origin', adminOrigin)
      .set('Content-Type', 'application/json')
      .send({ email: 'not-an-email', password: 'SomeValidPassword123!' });

    expect(malformedRes.status).toBe(unknownRes.status);
    expect(malformedRes.body).toEqual(unknownRes.body);
  });

  it('rejects object, array, number, null email or password with 400 and NO details', async () => {
    const invalidTypes = [
      { email: { $ne: '' }, password: 'password123' },
      { email: ['admin@example.com'], password: 'password123' },
      { email: 12345, password: 'password123' },
      { email: null, password: 'password123' },
      { email: 'admin@example.com', password: { $gt: '' } },
      { email: 'admin@example.com', password: ['pass'] },
      { email: 'admin@example.com', password: 12345 },
      { email: 'admin@example.com', password: null },
      { email: '', password: 'password123' },
      { email: 'admin@example.com', password: '' },
    ];

    for (const body of invalidTypes) {
      const res = await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .set('Content-Type', 'application/json')
        .send(body);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        error: {
          code: ErrorCodes.VALIDATION_ERROR,
          message: 'Invalid request body',
        },
      });
      expect(res.body.error).not.toHaveProperty('details');
    }
  });

  it('rejects extra fields with 400 and NO details', async () => {
    const res = await request(app)
      .post('/api/v1/admin/auth/login')
      .set('Origin', adminOrigin)
      .set('Content-Type', 'application/json')
      .send({
        email: 'admin@example.com',
        password: 'ValidPassword123!',
        extra: 'attacker-injected',
      });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'Invalid request body',
      },
    });
    expect(res.body.error).not.toHaveProperty('details');
  });

  it('rejects 255-character email with 400 and NO details', async () => {
    const longEmail = 'a'.repeat(243) + '@example.com'; // length 255
    expect(longEmail.length).toBe(255);

    const res = await request(app)
      .post('/api/v1/admin/auth/login')
      .set('Origin', adminOrigin)
      .set('Content-Type', 'application/json')
      .send({ email: longEmail, password: 'ValidPassword123!' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'Invalid request body',
      },
    });
    expect(res.body.error).not.toHaveProperty('details');
  });

  it('rejects 129-character password with 400 and NO details', async () => {
    const longPassword = 'p'.repeat(129);
    expect(longPassword.length).toBe(129);

    const res = await request(app)
      .post('/api/v1/admin/auth/login')
      .set('Origin', adminOrigin)
      .set('Content-Type', 'application/json')
      .send({ email: 'admin@example.com', password: longPassword });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'Invalid request body',
      },
    });
    expect(res.body.error).not.toHaveProperty('details');
  });

  it('rejects NoSQL payload objects with 400 and NO details', async () => {
    const res = await request(app)
      .post('/api/v1/admin/auth/login')
      .set('Origin', adminOrigin)
      .set('Content-Type', 'application/json')
      .send({ email: { $gt: '' }, password: { $gt: '' } });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'Invalid request body',
      },
    });
    expect(res.body.error).not.toHaveProperty('details');
  });

  it('timing of malformed vs unknown email within loose tolerance over 10 samples each', async () => {
    // Assert via spy that password verifier is called exactly once with the dummy hash for BOTH cases
    const verifySpy = vi.spyOn(passwordModule, 'verifyPassword');

    await request(app)
      .post('/api/v1/admin/auth/login')
      .set('Origin', adminOrigin)
      .set('Content-Type', 'application/json')
      .send({ email: 'unknown-sample@example.com', password: 'ValidPassword123!' });

    expect(verifySpy).toHaveBeenCalledTimes(1);
    expect(verifySpy.mock.calls[0][1]).toBe(DUMMY_ARGON2_HASH);

    verifySpy.mockClear();

    await request(app)
      .post('/api/v1/admin/auth/login')
      .set('Origin', adminOrigin)
      .set('Content-Type', 'application/json')
      .send({ email: 'malformed-email-sample', password: 'ValidPassword123!' });

    expect(verifySpy).toHaveBeenCalledTimes(1);
    expect(verifySpy.mock.calls[0][1]).toBe(DUMMY_ARGON2_HASH);

    verifySpy.mockRestore();

    const unknownTimes: number[] = [];
    const malformedTimes: number[] = [];

    // 5 interleaved samples per case
    for (let i = 0; i < 5; i++) {
      const t0 = performance.now();
      await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .set('Content-Type', 'application/json')
        .send({ email: `unknown-iter-${i}@example.com`, password: 'ValidPassword123!' });
      unknownTimes.push(performance.now() - t0);

      const t1 = performance.now();
      await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .set('Content-Type', 'application/json')
        .send({ email: `malformed-iter-${i}`, password: 'ValidPassword123!' });
      malformedTimes.push(performance.now() - t1);
    }

    const calcMedian = (arr: number[]): number => {
      const sorted = [...arr].sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    };

    const medianUnknown = calcMedian(unknownTimes);
    const medianMalformed = calcMedian(malformedTimes);
    const diff = Math.abs(medianMalformed - medianUnknown);
    const ratio = medianMalformed / (medianUnknown || 1);

    // Fail only if one median is more than 3x the other AND the absolute difference exceeds 250 ms
    const exceedsRatio = ratio > 3.0 || ratio < 1 / 3.0;
    const exceedsDiff = diff > 250;
    expect(exceedsRatio && exceedsDiff).toBe(false);
  });
});
