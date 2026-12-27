import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { Types } from 'mongoose';
import { ErrorCodes } from '@site/shared';
import { createApp } from '../app.js';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { mockTestEnv } from './testEnv.js';
import { User, type UserDocument } from '../models/User.js';
import { Session } from '../models/Session.js';
import { Lead } from '../models/Lead.js';
import { AuditLog } from '../models/AuditLog.js';
import { createSession, computeCsrfToken } from '../services/session.js';
import { getSessionCookieName } from '../lib/cookie.js';

describe('ITEM 6: Lead Status Concurrency and Audit Accuracy', () => {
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
    await Lead.createIndexes();
    await AuditLog.createIndexes();
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    app = createApp({ env: testEnv });
    await User.deleteMany({});
    await Session.deleteMany({});
    await Lead.deleteMany({});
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

  it('two parallel status changes with same If-Match produce one 200 and one 409 and audit from/to is consistent with winner', async () => {
    const lead = await Lead.create({
      name: 'Concurrent Lead',
      email: 'concurrent@enterprise.org',
      company: 'Enterprise Org',
      interestCategory: 'security',
      message: 'Parallel status test message.',
      consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
      source: { page: '/contact', ipHash: 'hash', userAgent: 'agent' },
      status: 'new',
      revision: 0,
      notes: [],
      expiresAt: new Date(Date.now() + 100000),
    });

    // Fire two parallel PATCH requests with the same If-Match: "0"
    const [res1, res2] = await Promise.all([
      request(app)
        .patch(`/api/v1/admin/leads/${lead._id}`)
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie)
        .set('X-CSRF-Token', csrfToken)
        .set('If-Match', '"0"')
        .send({ status: 'contacted' }),
      request(app)
        .patch(`/api/v1/admin/leads/${lead._id}`)
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie)
        .set('X-CSRF-Token', csrfToken)
        .set('If-Match', '"0"')
        .send({ status: 'qualified' }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([200, 409]);

    const winnerRes = res1.status === 200 ? res1 : res2;
    const loserRes = res1.status === 409 ? res1 : res2;

    expect(loserRes.body.error.code).toBe(ErrorCodes.CONFLICT);
    expect(loserRes.body.error.message).toBe('Document revision mismatch');

    const winnerStatus = winnerRes.body.data.status;
    expect(['contacted', 'qualified']).toContain(winnerStatus);
    expect(winnerRes.headers.etag).toBe('"1"');
    expect(winnerRes.body.data.revision).toBe(1);

    // Verify audit log entries
    const auditLogs = await AuditLog.find({
      entityType: 'Lead',
      entityId: String(lead._id),
      action: 'lead.status',
    }).lean();

    expect(auditLogs.length).toBe(1);
    const log = auditLogs[0]!;

    const statusChange = log.changes.find((c) => c.field === 'status');
    expect(statusChange).toBeDefined();
    expect(statusChange!.from).toBe('new');
    expect(statusChange!.to).toBe(winnerStatus);

    // Verify final document in database
    const finalLead = await Lead.findById(lead._id);
    expect(finalLead!.status).toBe(winnerStatus);
    expect(finalLead!.revision).toBe(1);
  });
});
