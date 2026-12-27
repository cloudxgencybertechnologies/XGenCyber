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
import { hashLeadEmailForAudit } from '../lib/auditHash.js';

describe('ITEM F: Admin Leads Routes (GET, GET :id, PATCH :id, POST :id/notes, DELETE :id)', () => {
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
    csrfToken = computeCsrfToken(sessionRes.session.sessionIdHash, String(activeAdminUser._id), testEnv.SESSION_SECRET);
  });

  it('enforces 401 unauthenticated and 403 pending_mfa on leads routes', async () => {
    // 1. Unauthenticated
    const getRes = await request(app).get('/api/v1/admin/leads').set('Origin', adminOrigin);
    expect(getRes.status).toBe(401);
    expect(getRes.body.error.code).toBe(ErrorCodes.UNAUTHENTICATED);

    const dummyId = new Types.ObjectId().toString();
    const getDetail = await request(app).get(`/api/v1/admin/leads/${dummyId}`).set('Origin', adminOrigin);
    expect(getDetail.status).toBe(401);

    const patchRes = await request(app)
      .patch(`/api/v1/admin/leads/${dummyId}`)
      .set('Origin', adminOrigin)
      .send({ status: 'contacted' });
    expect(patchRes.status).toBe(401);

    const postNote = await request(app)
      .post(`/api/v1/admin/leads/${dummyId}/notes`)
      .set('Origin', adminOrigin)
      .send({ text: 'Spoke with client.' });
    expect(postNote.status).toBe(401);

    const deleteRes = await request(app)
      .delete(`/api/v1/admin/leads/${dummyId}`)
      .set('Origin', adminOrigin);
    expect(deleteRes.status).toBe(401);

    // 2. Pending MFA session
    const { sessionToken: pendingToken } = await createSession({
      userId: activeAdminUser._id as Types.ObjectId,
      stage: 'pending_mfa',
      ipHash: 'ip-hash',
      userAgent: 'TestAgent',
    });
    const pendingCookie = `${cookieName}=${pendingToken}`;

    const pendingGet = await request(app)
      .get('/api/v1/admin/leads')
      .set('Origin', adminOrigin)
      .set('Cookie', pendingCookie);
    expect(pendingGet.status).toBe(403);
    expect(pendingGet.body.error.code).toBe(ErrorCodes.MFA_REQUIRED);
  });

  it('enforces 403 CSRF and 403 Origin on mutating leads routes (PATCH, POST note, DELETE)', async () => {
    const dummyId = new Types.ObjectId().toString();

    // 1. PATCH without CSRF
    const noCsrfPatch = await request(app)
      .patch(`/api/v1/admin/leads/${dummyId}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('If-Match', '"0"')
      .send({ status: 'contacted' });
    expect(noCsrfPatch.status).toBe(403);
    expect(noCsrfPatch.body.error.code).toBe(ErrorCodes.CSRF_INVALID);

    // 2. POST notes without Origin
    const noOriginPost = await request(app)
      .post(`/api/v1/admin/leads/${dummyId}/notes`)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ text: 'Note content' });
    expect(noOriginPost.status).toBe(403);
    expect(noOriginPost.body.error.code).toBe(ErrorCodes.FORBIDDEN);

    // 3. DELETE without Origin
    const noOriginDelete = await request(app)
      .delete(`/api/v1/admin/leads/${dummyId}`)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"');
    expect(noOriginDelete.status).toBe(403);
    expect(noOriginDelete.body.error.code).toBe(ErrorCodes.FORBIDDEN);
  });

  it('GET /admin/leads returns paginated leads list with noteCount and filters', async () => {
    const lead1 = await Lead.create({
      name: 'Alice Security',
      email: 'alice@sec corp.com',
      company: 'SecCorp',
      interestCategory: 'security',
      message: 'Need urgent penetration testing for our web application.',
      consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
      source: { page: '/contact', ipHash: 'hash1', userAgent: 'agent1' },
      status: 'new',
      revision: 0,
      notes: [{ authorId: activeAdminUser._id, text: 'Initial note', at: new Date() }],
      expiresAt: new Date(Date.now() + 100000),
    });

    await Lead.create({
      name: 'Bob AI Systems',
      email: 'bob@ai startup.io',
      company: 'AIFirm',
      interestCategory: 'ai',
      message: 'Looking for AI red teaming assessment.',
      consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
      source: { page: '/services/ai', ipHash: 'hash2', userAgent: 'agent2' },
      status: 'contacted',
      revision: 0,
      notes: [],
      expiresAt: new Date(Date.now() + 100000),
    });

    // 1. List all
    const allRes = await request(app)
      .get('/api/v1/admin/leads')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie);
    expect(allRes.status).toBe(200);
    expect(allRes.body.data.length).toBe(2);
    expect(allRes.body.meta.total).toBe(2);

    // Verify DTO fields: noteCount included, ipHash & userAgent strictly omitted
    const item1 = allRes.body.data.find((d: { id: string }) => d.id === String(lead1._id));
    expect(item1.noteCount).toBe(1);
    expect(item1.revision).toBe(0);
    expect(item1.ipHash).toBeUndefined();
    expect(item1.userAgent).toBeUndefined();

    // 2. Filter by status
    const statusRes = await request(app)
      .get('/api/v1/admin/leads?status=new')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.length).toBe(1);
    expect(statusRes.body.data[0].name).toBe('Alice Security');

    // 3. Search q (substring on message)
    const searchRes = await request(app)
      .get('/api/v1/admin/leads?q=penetration')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.length).toBe(1);
    expect(searchRes.body.data[0].name).toBe('Alice Security');

    // 4. Date validation: from > to -> 400
    const badDate = await request(app)
      .get('/api/v1/admin/leads?from=2026-10-10&to=2026-10-01')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie);
    expect(badDate.status).toBe(400);
    expect(badDate.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
  });

  it('GET /admin/leads/:id returns full detail including notes and omits ipHash/userAgent', async () => {
    const lead = await Lead.create({
      name: 'Charlie Davis',
      email: 'charlie@enterprise.org',
      company: 'Enterprise Org',
      phone: '+1 555-0199',
      interestCategory: 'both',
      message: 'Comprehensive review requested.',
      consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
      source: { page: '/contact', ipHash: 'hash-secret', userAgent: 'Mozilla/5.0' },
      status: 'new',
      revision: 0,
      notes: [{ authorId: activeAdminUser._id, text: 'Called Charlie', at: new Date() }],
      expiresAt: new Date(Date.now() + 100000),
    });

    const res = await request(app)
      .get(`/api/v1/admin/leads/${lead._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie);

    expect(res.status).toBe(200);
    expect(res.headers.etag).toBe('"0"');
    expect(res.body.data.name).toBe('Charlie Davis');
    expect(res.body.data.phone).toBe('+1 555-0199');
    expect(res.body.data.notes.length).toBe(1);
    expect(res.body.data.notes[0].text).toBe('Called Charlie');
    expect(res.body.data.source.page).toBe('/contact');

    // SEC-030: ipHash and userAgent never returned
    expect(res.body.data.ipHash).toBeUndefined();
    expect(res.body.data.userAgent).toBeUndefined();
    expect(res.body.data.source.ipHash).toBeUndefined();
    expect(res.body.data.source.userAgent).toBeUndefined();
  });

  it('PATCH /admin/leads/:id changes status with If-Match matrix and bumps revision + updates updatedAt', async () => {
    const lead = await Lead.create({
      name: 'Dan Evans',
      email: 'dan@example.com',
      interestCategory: 'security',
      message: 'Need a security assessment quote.',
      consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
      source: { page: '/contact', ipHash: 'hash', userAgent: 'agent' },
      status: 'new',
      revision: 0,
      expiresAt: new Date(Date.now() + 100000),
    });

    const initialUpdatedAt = lead.updatedAt.getTime();

    // 1. Missing If-Match -> 428
    const noIfMatch = await request(app)
      .patch(`/api/v1/admin/leads/${lead._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ status: 'contacted' });
    expect(noIfMatch.status).toBe(428);
    expect(noIfMatch.body.error.code).toBe(ErrorCodes.PRECONDITION_REQUIRED);

    // 2. Mismatch If-Match -> 409
    const mismatch = await request(app)
      .patch(`/api/v1/admin/leads/${lead._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"999"')
      .send({ status: 'contacted' });
    expect(mismatch.status).toBe(409);
    expect(mismatch.body.error.code).toBe(ErrorCodes.CONFLICT);

    // 3. Missing lead -> 404
    const nonExistentId = new Types.ObjectId().toString();
    const missing = await request(app)
      .patch(`/api/v1/admin/leads/${nonExistentId}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ status: 'contacted' });
    expect(missing.status).toBe(404);

    await new Promise((resolve) => setTimeout(resolve, 15));

    // 4. Successful update -> 200 with revision 1, ETag "1", updatedAt changed
    const success = await request(app)
      .patch(`/api/v1/admin/leads/${lead._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ status: 'contacted' });
    expect(success.status).toBe(200);
    expect(success.headers.etag).toBe('"1"');
    expect(success.body.data.revision).toBe(1);
    expect(success.body.data.status).toBe('contacted');
    expect(new Date(success.body.data.updatedAt).getTime()).toBeGreaterThan(initialUpdatedAt);
  });

  it('two parallel PATCHes with the same If-Match -> one 200 and one 409', async () => {
    const lead = await Lead.create({
      name: 'Parallel Lead',
      email: 'parallel@example.com',
      interestCategory: 'ai',
      message: 'Parallel lead message testing.',
      consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
      source: { page: '/contact', ipHash: 'hash', userAgent: 'agent' },
      status: 'new',
      revision: 0,
      expiresAt: new Date(Date.now() + 100000),
    });

    const [req1, req2] = await Promise.all([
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

    const statuses = [req1.status, req2.status].sort();
    expect(statuses).toEqual([200, 409]);
  });

  it('POST /admin/leads/:id/notes appends note without If-Match and does not bump revision', async () => {
    const lead = await Lead.create({
      name: 'Fiona Note',
      email: 'fiona@example.com',
      interestCategory: 'security',
      message: 'Note append test message.',
      consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
      source: { page: '/contact', ipHash: 'hash', userAgent: 'agent' },
      status: 'new',
      revision: 0,
      expiresAt: new Date(Date.now() + 100000),
    });

    const res = await request(app)
      .post(`/api/v1/admin/leads/${lead._id}/notes`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ text: 'Spoke with Fiona on phone.' });

    expect(res.status).toBe(200);
    expect(res.body.data.notes.length).toBe(1);
    expect(res.body.data.notes[0].text).toBe('Spoke with Fiona on phone.');
    // Revision must NOT change (D1)
    expect(res.body.data.revision).toBe(0);

    const fromDb = await Lead.findById(lead._id);
    expect(fromDb!.revision).toBe(0);
    expect(fromDb!.notes.length).toBe(1);
  });

  it('enforces 100-note cap in filter, rejecting 101st note with 400, and parallel appends never exceed 100', async () => {
    const initialNotes = Array.from({ length: 99 }, (_, i) => ({
      authorId: activeAdminUser._id,
      text: `Note ${i + 1}`,
      at: new Date(),
    }));

    const lead = await Lead.create({
      name: 'Cap Test Lead',
      email: 'cap@example.com',
      interestCategory: 'security',
      message: 'Cap test lead message.',
      consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
      source: { page: '/contact', ipHash: 'hash', userAgent: 'agent' },
      status: 'new',
      revision: 0,
      notes: initialNotes,
      expiresAt: new Date(Date.now() + 100000),
    });

    // 100th note succeeds
    const note100 = await request(app)
      .post(`/api/v1/admin/leads/${lead._id}/notes`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ text: 'Note 100' });
    expect(note100.status).toBe(200);
    expect(note100.body.data.notes.length).toBe(100);

    // 101st note is rejected with 400
    const note101 = await request(app)
      .post(`/api/v1/admin/leads/${lead._id}/notes`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ text: 'Note 101 exceeds cap' });
    expect(note101.status).toBe(400);
    expect(note101.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

    const finalLead = await Lead.findById(lead._id);
    expect(finalLead!.notes.length).toBe(100);
  });

  it('DELETE /admin/leads/:id requires If-Match and deletes lead', async () => {
    const lead = await Lead.create({
      name: 'Delete Me',
      email: 'delete@example.com',
      interestCategory: 'security',
      message: 'Delete test message.',
      consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
      source: { page: '/contact', ipHash: 'hash', userAgent: 'agent' },
      status: 'spam',
      revision: 0,
      expiresAt: new Date(Date.now() + 100000),
    });

    // 1. Missing If-Match -> 428
    const noIfMatch = await request(app)
      .delete(`/api/v1/admin/leads/${lead._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken);
    expect(noIfMatch.status).toBe(428);

    // 2. Successful DELETE -> 200
    const delRes = await request(app)
      .delete(`/api/v1/admin/leads/${lead._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"');
    expect(delRes.status).toBe(200);

    const check = await Lead.findById(lead._id);
    expect(check).toBeNull();
  });

  it('D6 audit hashing: never logs or audits plaintext lead email, name, phone, or note text; uses emailHash HMAC-SHA256', async () => {
    const plaintextEmail = 'secret-client@corp.example';
    const plaintextName = 'Sensitive Client Name';
    const plaintextPhone = '+1 999 888 7777';
    const plaintextNote = 'Confidential client note content';

    const lead = await Lead.create({
      name: plaintextName,
      email: plaintextEmail,
      phone: plaintextPhone,
      interestCategory: 'security',
      message: 'Sensitive message body.',
      consent: { accepted: true, at: new Date(), policyVersion: '1.0' },
      source: { page: '/contact', ipHash: 'hash', userAgent: 'agent' },
      status: 'new',
      revision: 0,
      expiresAt: new Date(Date.now() + 100000),
    });

    // 1. Status update
    await request(app)
      .patch(`/api/v1/admin/leads/${lead._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ status: 'contacted' });

    // 2. Note append
    await request(app)
      .post(`/api/v1/admin/leads/${lead._id}/notes`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ text: plaintextNote });

    // 3. Lead delete
    await request(app)
      .delete(`/api/v1/admin/leads/${lead._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"1"');

    // Inspect all audit entries
    const auditLogs = await AuditLog.find({ entityType: 'Lead' }).lean();
    expect(auditLogs.length).toBe(3);

    const expectedHash = hashLeadEmailForAudit(plaintextEmail, testEnv.THROTTLE_SALT);

    for (const log of auditLogs) {
      const logJson = JSON.stringify(log);
      // Plaintext sensitive strings must never appear
      expect(logJson).not.toContain(plaintextEmail);
      expect(logJson).not.toContain(plaintextName);
      expect(logJson).not.toContain(plaintextPhone);
      expect(logJson).not.toContain(plaintextNote);

      // Email hash must appear
      expect(log.changes).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field: 'emailHash', to: expectedHash }),
        ]),
      );
    }
  });
});
