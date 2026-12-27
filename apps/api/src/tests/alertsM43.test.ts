import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { createApp } from '../app.js';
import { mockTestEnv } from './testEnv.js';
import { User, Session, LoginThrottle } from '../models/index.js';
import { mailer, getSentEmails, clearSentEmails, sanitizeForEmail } from '../services/mailer.js';
import { hashPassword } from '../lib/password.js';

describe('ITEM C - No attacker-controlled alert content or recipients', () => {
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
    clearSentEmails();
  });

  it('sanitizeForEmail strips "\\r\\nBcc: x" in a name and removes control characters', () => {
    const maliciousName = 'Alice\r\nBcc: attacker@evil.com';
    const sanitized = sanitizeForEmail(maliciousName);
    expect(sanitized).not.toContain('\r');
    expect(sanitized).not.toContain('\n');
    expect(sanitized).toBe('AliceBcc: attacker@evil.com');

    // Also verify control characters
    const controlChars = 'Admin\x00\x08\x1B\x7FUser';
    expect(sanitizeForEmail(controlChars)).toBe('AdminUser');
  });

  it('10 failures for an unknown email -> zero emails', async () => {
    // Create an active admin to receive alerts if any are sent
    const passwordHash = await hashPassword('ValidPassword123!', undefined, '127.0.0.1');
    await User.create({
      email: 'admin_recipient@example.com',
      name: 'Admin Recipient',
      role: 'admin',
      isActive: true,
      passwordHash,
    });

    clearSentEmails();

    for (let i = 1; i <= 10; i++) {
      const res = await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .set('X-Forwarded-For', `10.10.${i}.1`)
        .send({ email: 'unknown_victim@example.com', password: 'WrongPassword!' });
      expect(res.status).toBe(401);
    }

    const sent = getSentEmails();
    expect(sent).toHaveLength(0);
  });

  it('10 failures for a malformed email -> zero emails', async () => {
    const passwordHash = await hashPassword('ValidPassword123!', undefined, '127.0.0.1');
    await User.create({
      email: 'admin_recipient@example.com',
      name: 'Admin Recipient',
      role: 'admin',
      isActive: true,
      passwordHash,
    });

    clearSentEmails();

    for (let i = 1; i <= 10; i++) {
      const res = await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .set('X-Forwarded-For', `10.10.${i}.2`)
        .send({ email: 'not-an-email-format', password: 'WrongPassword!' });
      expect(res.status).toBe(401);
    }

    const sent = getSentEmails();
    expect(sent).toHaveLength(0);
  });

  it('10 failures for an existing active admin -> one alert to each active admin and second burst within an hour -> none', async () => {
    const passwordHash = await hashPassword('ValidPassword123!', undefined, '127.0.0.1');
    const existingAdmin = await User.create({
      email: 'target_admin@example.com',
      name: 'Target Admin',
      role: 'admin',
      isActive: true,
      passwordHash,
      mfa: { enabled: true, secretEnc: 'sec', recoveryCodeHashes: [] },
    });

    await User.create({
      email: 'second_admin@example.com',
      name: 'Second Admin',
      role: 'admin',
      isActive: true,
      passwordHash,
      mfa: { enabled: true, secretEnc: 'sec', recoveryCodeHashes: [] },
    });

    clearSentEmails();

    // 10 failures from distinct IPs
    for (let i = 1; i <= 10; i++) {
      const res = await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .set('X-Forwarded-For', `10.20.${i}.1`)
        .send({ email: 'target_admin@example.com', password: 'WrongPassword!' });
      expect(res.status).toBe(401);
    }

    // Yield macro-task / micro-task queue for non-blocking void alert dispatch
    await new Promise((resolve) => setTimeout(resolve, 50));

    const sentFirstBurst = getSentEmails();
    // Exactly one alert per active admin (target_admin and second_admin)
    const alertEmails = sentFirstBurst.filter((e) =>
      e.subject.includes('Excessive Failed Login Attempts') && e.text.includes(existingAdmin.email),
    );
    expect(alertEmails).toHaveLength(2);
    expect(alertEmails.map((e) => e.to).sort()).toEqual(
      ['target_admin@example.com', 'second_admin@example.com'].sort(),
    );

    // Second burst within an hour -> zero further alerts
    clearSentEmails();
    for (let i = 11; i <= 20; i++) {
      const res = await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .set('X-Forwarded-For', `10.20.${i}.1`)
        .send({ email: 'target_admin@example.com', password: 'WrongPassword!' });
      expect(res.status).toBe(401);
    }

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(getSentEmails()).toHaveLength(0);
  });

  it('mailer transport throwing -> same HTTP status and body', async () => {
    const passwordHash = await hashPassword('ValidPassword123!', undefined, '127.0.0.1');
    await User.create({
      email: 'target_throw@example.com',
      name: 'Target Throw',
      role: 'admin',
      isActive: true,
      passwordHash,
      mfa: { enabled: true, secretEnc: 'sec', recoveryCodeHashes: [] },
    });

    const sendSpy = vi.spyOn(mailer, 'sendFailedLoginCeilingAlert').mockRejectedValueOnce(new Error('SMTP down'));

    for (let i = 1; i <= 10; i++) {
      const res = await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .set('X-Forwarded-For', `10.30.${i}.1`)
        .send({ email: 'target_throw@example.com', password: 'WrongPassword!' });

      expect(res.status).toBe(401);
      expect(res.body).toEqual({
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid email or password',
        },
      });
    }

    sendSpy.mockRestore();
  });

  it('no recipient anywhere equals an address supplied in the request', async () => {
    const passwordHash = await hashPassword('ValidPassword123!', undefined, '127.0.0.1');
    await User.create({
      email: 'real_admin@example.com',
      name: 'Real Admin',
      role: 'admin',
      isActive: true,
      passwordHash,
      mfa: { enabled: true, secretEnc: 'sec', recoveryCodeHashes: [] },
    });

    clearSentEmails();

    const attackerTarget = 'victim_external@thirdparty.com';
    for (let i = 1; i <= 10; i++) {
      await request(app)
        .post('/api/v1/admin/auth/login')
        .set('Origin', adminOrigin)
        .set('X-Forwarded-For', `10.40.${i}.1`)
        .send({ email: attackerTarget, password: 'WrongPassword!' });
    }

    const sent = getSentEmails();
    for (const msg of sent) {
      expect(msg.to).not.toBe(attackerTarget);
      expect(msg.text).not.toContain(attackerTarget);
    }
  });
});
