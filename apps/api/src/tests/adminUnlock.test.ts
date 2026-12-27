import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { PassThrough } from 'node:stream';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { User, LoginThrottle, AuditLog } from '../models/index.js';
import { runUnlockAdminCli } from '../scripts/adminUnlock.js';
import { mockTestEnv } from './testEnv.js';
import { recordFailedAttempt, computeThrottleKey } from '../services/throttle.js';
import { hashPassword } from '../lib/password.js';

describe('Milestone M4a — admin:unlock CLI & Emergency Unlocking (SEC-010)', () => {
  let dbHandle: TestDatabaseHandle;

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    await User.createIndexes();
    await LoginThrottle.createIndexes();
    await AuditLog.createIndexes();
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    await User.deleteMany({});
    await LoginThrottle.deleteMany({});
    await dbHandle.connection.collection('auditlogs').deleteMany({});
  });

  it('enforces TTY guard: rejects non-interactive execution without email', async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    const originalAllowNonTty = process.env.ALLOW_NON_TTY;
    delete process.env.ALLOW_NON_TTY;

    try {
      await expect(
        runUnlockAdminCli({
          env: mockTestEnv,
          input,
          output,
        }),
      ).rejects.toThrow(/Interactive terminal required: process.stdin is not a TTY\./);
    } finally {
      if (originalAllowNonTty) {
        process.env.ALLOW_NON_TTY = originalAllowNonTty;
      }
    }
  });

  it('rejects unknown administrator email addresses with clear error', async () => {
    await expect(
      runUnlockAdminCli({
        env: mockTestEnv,
        email: 'unknown@example.com',
      }),
    ).rejects.toThrow(/No administrator found with email 'unknown@example.com'\./);
  });

  it('successfully unlocks locked admin, clears throttle records, and writes AuditLog entry', async () => {
    const email = 'locked.admin@example.com';
    const passwordHash = await hashPassword('ValidPassword2026!#Strong', undefined, '127.0.0.1');

    // Create user in locked state
    const user = await User.create({
      email,
      name: 'Locked Admin',
      passwordHash,
      role: 'admin',
      isActive: true,
      failedLoginCount: 5,
      lockedUntil: new Date(Date.now() + 15 * 60 * 1000),
      failedPasswordReauthCount: 2,
      mfa: {
        enabled: true,
        secretEnc: 'enc-secret',
        recoveryCodeHashes: [],
        failedAttempts: 4,
        lockedUntil: new Date(Date.now() + 30 * 60 * 1000),
      },
      passwordChangedAt: new Date(),
    });

    // Create throttle records linked to this email
    const emailHmac = computeThrottleKey('email', email, mockTestEnv.THROTTLE_SALT);
    const keySubnet = 'subnet:locked-admin-subnet';
    await recordFailedAttempt(keySubnet, new Date(), emailHmac);
    await recordFailedAttempt(keySubnet, new Date(), emailHmac);
    await recordFailedAttempt(keySubnet, new Date(), emailHmac);

    const throttlesBefore = await LoginThrottle.countDocuments({ emailHash: emailHmac });
    expect(throttlesBefore).toBeGreaterThan(0);

    // Run unlock
    const result = await runUnlockAdminCli({
      env: mockTestEnv,
      email,
    });

    expect(result.userId).toBe(String(user._id));
    expect(result.email).toBe(email);
    expect(result.throttlesCleared).toBeGreaterThan(0);

    // Verify throttles cleared
    const throttlesAfter = await LoginThrottle.countDocuments({ emailHash: emailHmac });
    expect(throttlesAfter).toBe(0);

    // Verify user lock counters reset in DB
    const refreshedUser = await User.findById(user._id);
    expect(refreshedUser?.failedLoginCount).toBe(0);
    expect(refreshedUser?.lockedUntil).toBeNull();
    expect(refreshedUser?.failedPasswordReauthCount).toBe(0);
    expect(refreshedUser?.mfa?.failedAttempts).toBe(0);
    expect(refreshedUser?.mfa?.lockedUntil).toBeNull();

    // Verify AuditLog entry written
    const audit = await AuditLog.findOne({ entityType: 'User', entityId: String(user._id) });
    expect(audit).not.toBeNull();
    expect(audit?.action).toBe('admin.unlock');
    expect(audit?.ipHash).toBe('cli');
    expect(audit?.userAgent).toBe('CLI admin:unlock');
  });
});
