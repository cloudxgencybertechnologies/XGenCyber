import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { User, Session, LoginThrottle } from '../models/index.js';
import { mailer, getSentEmails, clearSentEmails } from '../services/mailer.js';
import { hashPassword } from '../lib/password.js';
import { logger } from '../lib/logger.js';

describe('ITEM D - Alert recipients direct query & cache removal', () => {
  let dbHandle: TestDatabaseHandle;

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

  it('a deactivated admin receives no alert on the next event', async () => {
    const passwordHash = await hashPassword('ValidPassword123!', undefined, '127.0.0.1');

    const admin1 = await User.create({
      email: 'active1@example.com',
      name: 'Active 1',
      role: 'admin',
      isActive: true,
      passwordHash,
    });

    const admin2 = await User.create({
      email: 'to_deactivate@example.com',
      name: 'Deactivate Admin',
      role: 'admin',
      isActive: true,
      passwordHash,
    });

    // Prime/send first alert event so cache would be warm
    await mailer.sendPasswordChangedAlert({ targetEmail: admin1.email });
    const initialEmails = getSentEmails();
    expect(initialEmails.map((e) => e.to).sort()).toEqual(
      ['active1@example.com', 'to_deactivate@example.com'].sort(),
    );

    // Deactivate admin2 via findOneAndUpdate (typical endpoint path)
    await User.findByIdAndUpdate(admin2._id, { $set: { isActive: false } });

    clearSentEmails();
    await mailer.sendPasswordChangedAlert({ targetEmail: admin1.email });

    const emailsAfterDeactivation = getSentEmails();
    expect(emailsAfterDeactivation.map((e) => e.to)).toEqual(['active1@example.com']);
  });

  it('a newly activated admin receives the very next alert', async () => {
    const passwordHash = await hashPassword('ValidPassword123!', undefined, '127.0.0.1');

    const admin1 = await User.create({
      email: 'active1@example.com',
      name: 'Active 1',
      role: 'admin',
      isActive: true,
      passwordHash,
    });

    // Prime cache with only admin1
    await mailer.sendPasswordChangedAlert({ targetEmail: admin1.email });
    expect(getSentEmails().map((e) => e.to)).toEqual(['active1@example.com']);

    // Newly activated admin
    await User.create({
      email: 'new_active@example.com',
      name: 'New Active',
      role: 'admin',
      isActive: true,
      passwordHash,
    });

    clearSentEmails();
    await mailer.sendPasswordChangedAlert({ targetEmail: admin1.email });

    const sent = getSentEmails();
    expect(sent.map((e) => e.to).sort()).toEqual(
      ['active1@example.com', 'new_active@example.com'].sort(),
    );
  });

  it('zero active admins -> no throw and an error log', async () => {
    // Database has 0 active admins
    clearSentEmails();
    const loggerSpy = vi.spyOn(logger, 'error');

    await expect(
      mailer.sendPasswordChangedAlert({ targetEmail: 'some@example.com' }),
    ).resolves.not.toThrow();

    expect(getSentEmails()).toHaveLength(0);
    expect(loggerSpy).toHaveBeenCalled();
    loggerSpy.mockRestore();
  });
});
