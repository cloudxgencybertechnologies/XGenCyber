import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { Types } from 'mongoose';
import { createApp } from '../app.js';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { mockTestEnv } from './testEnv.js';
import { User, type UserDocument } from '../models/User.js';
import { Session } from '../models/Session.js';
import { Setting } from '../models/Setting.js';
import { AuditLog } from '../models/AuditLog.js';
import { createSession, computeCsrfToken } from '../services/session.js';
import { getSessionCookieName } from '../lib/cookie.js';

describe('ITEM 5: Settings Audit Policy - No Values Stored in Audit Logs', () => {
  let dbHandle: TestDatabaseHandle;
  const testEnv = { ...mockTestEnv, TRUST_PROXY_HOPS: 1 };
  let app: Express;
  const cookieName = getSessionCookieName(testEnv);
  const adminOrigin = testEnv.ADMIN_ORIGIN;

  let activeAdminUser: UserDocument;
  let authCookie: string;
  let csrfToken: string;

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    await User.createIndexes();
    await Session.createIndexes();
    await Setting.createIndexes();
    await AuditLog.createIndexes();
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    app = createApp({ env: testEnv });
    await User.deleteMany({});
    await Session.deleteMany({});
    await Setting.deleteMany({});
    await dbHandle.connection.collection('auditlogs').deleteMany({});

    activeAdminUser = await User.create({
      email: 'admin@example.com',
      name: 'Admin Tester',
      role: 'admin',
      passwordHash: 'dummyhash',
      isActive: true,
      mfa: { enabled: true, secretEnc: 'enc' },
    });

    const sessionRes = await createSession({
      userId: activeAdminUser._id as Types.ObjectId,
      stage: 'authenticated',
      ipHash: 'ip-hash',
      userAgent: 'TestAgent',
    });

    authCookie = `${cookieName}=${sessionRes.sessionToken}`;
    csrfToken = computeCsrfToken(sessionRes.session.sessionIdHash, activeAdminUser._id, testEnv.SESSION_SECRET);
  });

  it('records { field: "value" } only without from/to and deep scan of AuditLog collection finds no sensitive strings', async () => {
    const email1 = 'alice-notify-secret@example.com';
    const email2 = 'bob-notify-secret@example.com';
    const contactEmail = 'contact-secret@example.com';
    const phone = '+1-800-SECRET-PHONE';
    const address = '456 Secret Fortress Way';

    // 1. PUT site.notifications with two emails
    const resNotifications = await request(app)
      .put('/api/v1/admin/settings/site.notifications')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({
        leadRecipients: [email1, email2],
      });

    expect(resNotifications.status).toBe(201);

    // 2. PUT site.contact with phone, email, address
    const resContact = await request(app)
      .put('/api/v1/admin/settings/site.contact')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({
        email: contactEmail,
        phone,
        address,
      });

    expect(resContact.status).toBe(201);

    // 3. Deep scan the AuditLog collection
    const allAuditLogs = await AuditLog.find({}).lean();
    expect(allAuditLogs.length).toBeGreaterThanOrEqual(2);

    const allLogsJson = JSON.stringify(allAuditLogs);

    // Assert that NONE of the sensitive strings are in the audit log
    expect(allLogsJson).not.toContain(email1);
    expect(allLogsJson).not.toContain(email2);
    expect(allLogsJson).not.toContain(contactEmail);
    expect(allLogsJson).not.toContain(phone);
    expect(allLogsJson).not.toContain(address);

    // Assert that each settings audit entry has changes: [{ field: 'value' }] without from or to
    const notificationAudit = allAuditLogs.find((l) => l.entityId === 'site.notifications');
    expect(notificationAudit).toBeDefined();
    expect(notificationAudit!.changes).toEqual([{ field: 'value' }]);

    const contactAudit = allAuditLogs.find((l) => l.entityId === 'site.contact');
    expect(contactAudit).toBeDefined();
    expect(contactAudit!.changes).toEqual([{ field: 'value' }]);

    // Update existing setting with new values (transition check)
    const resUpdate = await request(app)
      .put('/api/v1/admin/settings/site.contact')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({
        email: 'contact-second@example.com',
        phone: '+1-800-SECOND-PHONE',
      });

    expect(resUpdate.status).toBe(200);

    const allLogsAfterUpdate = await AuditLog.find({}).lean();
    const allLogsAfterUpdateJson = JSON.stringify(allLogsAfterUpdate);
    expect(allLogsAfterUpdateJson).not.toContain('contact-second@example.com');
    expect(allLogsAfterUpdateJson).not.toContain('+1-800-SECOND-PHONE');

    const updateAudit = allLogsAfterUpdate.find((l) => l.action === 'setting.update');
    expect(updateAudit).toBeDefined();
    expect(updateAudit!.entityId).toBe('site.contact');
    expect(updateAudit!.changes).toEqual([{ field: 'value' }]);
  });
});
