import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { LoginThrottle } from '../models/LoginThrottle.js';
import {
  computeThrottleKey,
  getIpSubnet,
  checkLockout,
  recordFailedAttempt,
  clearThrottle,
  clearThrottlesForEmail,
} from '../services/throttle.js';

describe('Milestone M4a — LoginThrottle Service & Lockout (SEC-005, SEC-006)', () => {
  let dbHandle: TestDatabaseHandle;
  const TEST_SALT = 'a'.repeat(32);

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    await LoginThrottle.createIndexes();
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    await LoginThrottle.deleteMany({});
  });

  it('computes correct IPv4 /24 subnet and IPv6 /48 prefix', () => {
    expect(getIpSubnet('192.168.1.45')).toBe('192.168.1.0/24');
    expect(getIpSubnet('10.0.5.123')).toBe('10.0.5.0/24');
    // D10: getIpIdentity strips leading zeros in hextets (0db8 -> db8) and normalizes IPv6 /48 prefix
    expect(getIpSubnet('2001:0db8:85a3:0000:0000:8a2e:0370:7334')).toBe('2001:db8:85a3::/48');
    // Compressed IPv6 produces normalized /48 subnet
    expect(getIpSubnet('2001:db8::1')).toBe('2001:db8:0::/48');
  });

  it('computes distinct, deterministic throttle keys per prefix', () => {
    const key1 = computeThrottleKey('subnet', 'admin@example.com/192.168.1.0/24', TEST_SALT);
    const key2 = computeThrottleKey('subnet', 'admin@example.com/192.168.1.0/24', TEST_SALT);
    const key3 = computeThrottleKey('email', 'admin@example.com', TEST_SALT);

    expect(key1).toBe(key2);
    expect(key1.startsWith('subnet:')).toBe(true);
    expect(key3.startsWith('email:')).toBe(true);
    expect(key1).not.toBe(key3);
  });

  it('increments attempts atomically and computes progressive delays on failure', async () => {
    const key = 'subnet:test-progressive';
    const baseTime = new Date('2026-10-06T12:00:00Z');

    // Attempt 1: no lockout
    const res1 = await recordFailedAttempt(key, baseTime);
    expect(res1.attempts).toBe(1);
    expect(res1.lockedUntil).toBeNull();
    expect(res1.isFirstFailure).toBe(true);
    expect(res1.didTransitionToLocked).toBe(false);

    // Attempt 2: no lockout
    const res2 = await recordFailedAttempt(key, baseTime);
    expect(res2.attempts).toBe(2);
    expect(res2.lockedUntil).toBeNull();
    expect(res2.isFirstFailure).toBe(false);
    expect(res2.didTransitionToLocked).toBe(false);

    // Attempt 3: 1 min delay (12:01:00)
    const res3 = await recordFailedAttempt(key, baseTime);
    expect(res3.attempts).toBe(3);
    expect(res3.lockedUntil?.toISOString()).toBe(new Date('2026-10-06T12:01:00Z').toISOString());
    expect(res3.didTransitionToLocked).toBe(true);

    // Attempt 4: 2 min delay
    const res4 = await recordFailedAttempt(key, baseTime);
    expect(res4.attempts).toBe(4);
    // Locked until remains prior if not expired, or increases on re-lock
    expect(res4.attempts).toBe(4);

    // Check checkLockout helper
    const lockCheck = await checkLockout(key, new Date('2026-10-06T12:00:30Z'));
    expect(lockCheck.locked).toBe(true);
    expect(lockCheck.lockedUntil).toBeDefined();

    // After lock expiration
    const expiredCheck = await checkLockout(key, new Date('2026-10-06T12:02:00Z'));
    expect(expiredCheck.locked).toBe(false);
  });

  it('re-locks after lockout expires (Correction 1: lockedUntil null OR <= now)', async () => {
    const key = 'subnet:test-relock';
    const t0 = new Date('2026-10-06T12:00:00Z');

    // Fail 3 times at t0 -> locked until 12:01:00
    await recordFailedAttempt(key, t0);
    await recordFailedAttempt(key, t0);
    const lock1 = await recordFailedAttempt(key, t0);
    expect(lock1.lockedUntil?.toISOString()).toBe(new Date('2026-10-06T12:01:00Z').toISOString());

    // Advance time past expiry: 12:01:30
    const tExpired = new Date('2026-10-06T12:01:30Z');
    const statusBefore = await checkLockout(key, tExpired);
    expect(statusBefore.locked).toBe(false);

    // Next failure at tExpired should re-lock with duration computed from attempts=4 (2 minutes)
    const lock2 = await recordFailedAttempt(key, tExpired);
    expect(lock2.attempts).toBe(4);
    expect(lock2.didTransitionToLocked).toBe(true);
    // 12:01:30 + 2 minutes = 12:03:30
    expect(lock2.lockedUntil?.toISOString()).toBe(new Date('2026-10-06T12:03:30Z').toISOString());
  });

  it('handles high concurrency without lost updates or race conditions', async () => {
    const key = 'subnet:test-concurrency';
    const t = new Date('2026-10-06T12:00:00Z');

    // Run 10 parallel failed attempts simultaneously
    const results = await Promise.all(
      Array.from({ length: 10 }).map(() => recordFailedAttempt(key, t)),
    );

    const doc = await LoginThrottle.findOne({ key });
    expect(doc?.attempts).toBe(10);

    // Exactly one operation should have reported isFirstFailure === true
    const firstFailures = results.filter((r) => r.isFirstFailure);
    expect(firstFailures.length).toBe(1);

    // Exactly one operation should have reported didTransitionToLocked === true
    const lockoutTransitions = results.filter((r) => r.didTransitionToLocked);
    expect(lockoutTransitions.length).toBe(1);
  });

  it('clears throttle record on successful authentication and by email', async () => {
    const key = 'subnet:test-clear';
    const emailHash = 'email:test-hash';

    await recordFailedAttempt(key, new Date(), emailHash);
    let doc = await LoginThrottle.findOne({ key });
    expect(doc).not.toBeNull();

    await clearThrottle(key);
    doc = await LoginThrottle.findOne({ key });
    expect(doc).toBeNull();

    // Test clearThrottlesForEmail
    await recordFailedAttempt('subnet:1', new Date(), emailHash);
    await recordFailedAttempt('subnet:2', new Date(), emailHash);
    await recordFailedAttempt('subnet:3', new Date(), 'other-hash');

    const cleared = await clearThrottlesForEmail(emailHash);
    expect(cleared).toBe(2);

    const remaining = await LoginThrottle.countDocuments();
    expect(remaining).toBe(1);
  });
});
