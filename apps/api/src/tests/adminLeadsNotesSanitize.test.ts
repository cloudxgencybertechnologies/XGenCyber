import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import mongoose, { Types } from 'mongoose';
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

describe('ITEM 2: Lead Notes Filter with sanitizeFilter enabled (Regression Test)', () => {
  let dbHandle: TestDatabaseHandle;
  const testEnv = { ...mockTestEnv, TRUST_PROXY_HOPS: 1 };
  let app: Express;
  const cookieName = getSessionCookieName(testEnv);
  const adminOrigin = testEnv.ADMIN_ORIGIN;

  let activeAdminUser: UserDocument;
  let authCookie: string;
  let csrfToken: string;

  beforeAll(async () => {
    // Explicitly enable sanitizeFilter as in production config (apps/api/src/config/database.ts)
    mongoose.set('sanitizeFilter', true);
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

  it('regression: appends notes 1, 2 and 100 successfully and rejects 101 with 400 under sanitizeFilter', async () => {
    const lead = await Lead.create({
      name: 'Fresh Lead',
      email: 'fresh@example.com',
      interestCategory: 'security',
      message: 'Testing notes under sanitizeFilter.',
      consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
      source: { page: '/contact', ipHash: 'hash1', userAgent: 'agent1' },
      status: 'new',
      revision: 0,
      notes: [],
      expiresAt: new Date(Date.now() + 100000),
    });

    // 1. Appending note #1 to a fresh lead
    const note1Res = await request(app)
      .post(`/api/v1/admin/leads/${lead._id}/notes`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ text: 'Note #1 on fresh lead' });

    expect(note1Res.status).toBe(200);
    expect(note1Res.body.data.notes.length).toBe(1);
    expect(note1Res.body.data.notes[0].text).toBe('Note #1 on fresh lead');

    // 2. Appending note #2
    const note2Res = await request(app)
      .post(`/api/v1/admin/leads/${lead._id}/notes`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ text: 'Note #2 on lead' });

    expect(note2Res.status).toBe(200);
    expect(note2Res.body.data.notes.length).toBe(2);

    // Seed up to 99 notes
    const batchNotes = Array.from({ length: 97 }, (_, i) => ({
      authorId: activeAdminUser._id as Types.ObjectId,
      text: `Batch Note ${i + 3}`,
      at: new Date(),
    }));
    await Lead.findByIdAndUpdate(lead._id, { $push: { notes: { $each: batchNotes } } });

    // Verify current count is 99
    const leadAt99 = await Lead.findById(lead._id);
    expect(leadAt99!.notes.length).toBe(99);

    // 3. Appending note #100
    const note100Res = await request(app)
      .post(`/api/v1/admin/leads/${lead._id}/notes`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ text: 'Note #100 reaches cap' });

    expect(note100Res.status).toBe(200);
    expect(note100Res.body.data.notes.length).toBe(100);

    // 4. Appending note #101 must be rejected with 400
    const note101Res = await request(app)
      .post(`/api/v1/admin/leads/${lead._id}/notes`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ text: 'Note #101 exceeds cap' });

    expect(note101Res.status).toBe(400);
    expect(note101Res.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
    expect(note101Res.body.error.message).toBe('Maximum 100 notes per lead reached');

    const finalLead = await Lead.findById(lead._id);
    expect(finalLead!.notes.length).toBe(100);
  });
});
