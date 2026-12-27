import { describe, it, expect } from 'vitest';
import {
  hashPassword,
  verifyPassword,
  checkNeedsRehash,
  validatePasswordAgainstPolicy,
  Argon2Queue,
  PasswordOverloadError,
} from '../lib/password.js';

describe('Milestone M3 — Password Hashing & Security Policy (SEC-002, RFC 9106)', () => {
  const testConfig = {
    memoryCost: 19456, // fast cost for test suite speed
    timeCost: 1,
    parallelism: 1,
  };

  it('hashes and verifies passwords correctly with Argon2id', async () => {
    const password = 'SuperSecurePassword2026!';
    const hash = await hashPassword(password, testConfig, '127.0.0.1');

    expect(hash.startsWith('$argon2id$')).toBe(true);

    const isValid = await verifyPassword(password, hash, '127.0.0.1');
    expect(isValid).toBe(true);

    const isInvalid = await verifyPassword('WrongPassword123!', hash, '127.0.0.1');
    expect(isInvalid).toBe(false);
  });

  it('detects when a hash needs rehashing due to parameter updates', async () => {
    const hash = await hashPassword(
      'ExamplePassword123!',
      {
        memoryCost: 8192,
        timeCost: 1,
        parallelism: 1,
      },
      '127.0.0.1',
    );

    // When checked against higher default config (64 MiB, t=3, p=4), needsRehash is true
    const needsRehash = checkNeedsRehash(hash, {
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });
    expect(needsRehash).toBe(true);

    // When checked against the exact same config, needsRehash is false
    const matchRehash = checkNeedsRehash(hash, {
      memoryCost: 8192,
      timeCost: 1,
      parallelism: 1,
    });
    expect(matchRehash).toBe(false);
  });

  describe('Argon2 Concurrency Queue and Overload Protection', () => {
    it('caps concurrent executions and throws PasswordOverloadError when queue exceeds limit', async () => {
      // Create a queue with maxConcurrent=1 and maxQueueSize=1
      const tinyQueue = new Argon2Queue(1, 1, 1000);

      // Task 1: blocks for 50ms
      const p1 = tinyQueue.run(
        () => new Promise((resolve) => setTimeout(() => resolve('done1'), 50)),
      );

      // Task 2: enters pending queue
      const p2 = tinyQueue.run(
        () => new Promise((resolve) => setTimeout(() => resolve('done2'), 50)),
      );

      // Task 3: queue is now full (maxQueueSize=1), must reject immediately with overload error
      await expect(
        tinyQueue.run(() => new Promise((resolve) => setTimeout(() => resolve('done3'), 50))),
      ).rejects.toThrow(PasswordOverloadError);

      const [r1, r2] = await Promise.all([p1, p2]);
      expect(r1).toBe('done1');
      expect(r2).toBe('done2');
    });

    it('rejects timed-out tasks in queue with clear overload error', async () => {
      // maxConcurrent=1, timeout=20ms
      const timeoutQueue = new Argon2Queue(1, 5, 20);

      // First task holds the single slot for 80ms
      const p1 = timeoutQueue.run(
        () => new Promise((resolve) => setTimeout(() => resolve('done1'), 80)),
      );

      // Second task enters queue with 20ms timeout
      const p2 = timeoutQueue.run(async () => 'done2');

      await expect(p2).rejects.toThrow(PasswordOverloadError);
      expect(await p1).toBe('done1');
    });
  });

  describe('Password Policy & Common Password Rejection', () => {
    it('rejects passwords shorter than 12 characters', () => {
      const res = validatePasswordAgainstPolicy('shortPass1!');
      expect(res.valid).toBe(false);
      expect(res.error).toContain('at least 12 characters');
    });

    it('rejects passwords found in the 10,000 common passwords blocklist', () => {
      // '123qweasdzxc' is directly in the 10k common password list
      const res = validatePasswordAgainstPolicy('123qweasdzxc');
      expect(res.valid).toBe(false);
      expect(res.error).toContain('too common');
    });

    it('rejects passwords containing the user email local part', () => {
      const res = validatePasswordAgainstPolicy('secureAkashdeep1234!', {
        email: 'akashdeep@company.com',
      });
      expect(res.valid).toBe(false);
      expect(res.error).toContain('email username');
    });

    it('rejects passwords containing user name parts', () => {
      const res = validatePasswordAgainstPolicy('mySecureVohra2026#', {
        name: 'Akash Vohra',
      });
      expect(res.valid).toBe(false);
      expect(res.error).toContain('parts of your name');
    });

    it('accepts strong unique passwords not in common list or matching user info', () => {
      const res = validatePasswordAgainstPolicy('X9#mK$9qL!2pZ@7vR', {
        email: 'admin@company.com',
        name: 'Jane Smith',
      });
      expect(res.valid).toBe(true);
      expect(res.error).toBeUndefined();
    });
  });
});
