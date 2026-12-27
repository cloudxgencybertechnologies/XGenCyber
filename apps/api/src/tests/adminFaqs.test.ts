import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { Types } from 'mongoose';
import { ErrorCodes } from '@site/shared';
import { createApp } from '../app.js';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { mockTestEnv } from './testEnv.js';
import { User, type UserDocument } from '../models/User.js';
import { Session } from '../models/Session.js';
import { Faq } from '../models/Faq.js';
import { AuditLog } from '../models/AuditLog.js';
import { createSession, computeCsrfToken } from '../services/session.js';
import { getSessionCookieName } from '../lib/cookie.js';

describe('ITEM E: Admin FAQ Routes (GET, POST, PATCH, DELETE /admin/faqs)', () => {
  let dbHandle: TestDatabaseHandle;
  const testEnv = { ...mockTestEnv, TRUST_PROXY_HOPS: 1 };
  let app: Express;
  const cookieName = getSessionCookieName(testEnv);
  const adminOrigin = testEnv.ADMIN_ORIGIN;

  let activeAdminUser: UserDocument;
  let authCookie: string;
  let csrfToken: string;
  let revalidateMock: ReturnType<typeof vi.fn>;

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    await User.createIndexes();
    await Session.createIndexes();
    await Faq.createIndexes();
    await AuditLog.createIndexes();
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    revalidateMock = vi.fn().mockResolvedValue(undefined);
    app = createApp({
      env: testEnv,
      revalidationClient: { revalidate: revalidateMock },
    });
    await User.deleteMany({});
    await Session.deleteMany({});
    await Faq.deleteMany({});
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

  it('enforces 401 unauthenticated and 403 pending_mfa on FAQ routes', async () => {
    // 1. Unauthenticated
    const getRes = await request(app).get('/api/v1/admin/faqs').set('Origin', adminOrigin);
    expect(getRes.status).toBe(401);
    expect(getRes.body.error.code).toBe(ErrorCodes.UNAUTHENTICATED);

    const postRes = await request(app)
      .post('/api/v1/admin/faqs')
      .set('Origin', adminOrigin)
      .send({ question: 'What is cybersecurity?', answer: 'Protecting systems and data.', scope: 'home' });
    expect(postRes.status).toBe(401);

    const dummyId = new Types.ObjectId().toString();
    const patchRes = await request(app)
      .patch(`/api/v1/admin/faqs/${dummyId}`)
      .set('Origin', adminOrigin)
      .send({ answer: 'Updated answer.' });
    expect(patchRes.status).toBe(401);

    const deleteRes = await request(app)
      .delete(`/api/v1/admin/faqs/${dummyId}`)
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
      .get('/api/v1/admin/faqs')
      .set('Origin', adminOrigin)
      .set('Cookie', pendingCookie);
    expect(pendingGet.status).toBe(403);
    expect(pendingGet.body.error.code).toBe(ErrorCodes.MFA_REQUIRED);
  });

  it('enforces 403 CSRF and 403 Origin on mutating FAQ routes (POST, PATCH, DELETE)', async () => {
    const dummyId = new Types.ObjectId().toString();

    // 1. POST without CSRF
    const noCsrfPost = await request(app)
      .post('/api/v1/admin/faqs')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .send({ question: 'What is AI?', answer: 'Machine intelligence.', scope: 'company' });
    expect(noCsrfPost.status).toBe(403);
    expect(noCsrfPost.body.error.code).toBe(ErrorCodes.CSRF_INVALID);

    // 2. POST without Origin
    const noOriginPost = await request(app)
      .post('/api/v1/admin/faqs')
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ question: 'What is AI?', answer: 'Machine intelligence.', scope: 'company' });
    expect(noOriginPost.status).toBe(403);
    expect(noOriginPost.body.error.code).toBe(ErrorCodes.FORBIDDEN);

    // 3. PATCH without CSRF
    const noCsrfPatch = await request(app)
      .patch(`/api/v1/admin/faqs/${dummyId}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('If-Match', '"0"')
      .send({ answer: 'Updated answer.' });
    expect(noCsrfPatch.status).toBe(403);
    expect(noCsrfPatch.body.error.code).toBe(ErrorCodes.CSRF_INVALID);

    // 4. DELETE without Origin
    const noOriginDelete = await request(app)
      .delete(`/api/v1/admin/faqs/${dummyId}`)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"');
    expect(noOriginDelete.status).toBe(403);
    expect(noOriginDelete.body.error.code).toBe(ErrorCodes.FORBIDDEN);
  });

  it('POST /admin/faqs creates FAQ with revision 0, ETag "0", and triggers revalidation for scope', async () => {
    const res = await request(app)
      .post('/api/v1/admin/faqs')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({
        question: 'How do you protect client data?',
        answer: 'We use strict encryption at rest and in transit.',
        scope: 'home',
        order: 1,
      });

    expect(res.status).toBe(201);
    expect(res.headers.etag).toBe('"0"');
    expect(res.body.data.revision).toBe(0);
    expect(res.body.data.question).toBe('How do you protect client data?');
    expect(res.body.data.scope).toBe('home');
    expect(res.body.data.status).toBe('draft');
    expect(revalidateMock).toHaveBeenCalledWith(['/']);

    // Check DB
    const dbFaq = await Faq.findById(res.body.data.id);
    expect(dbFaq).not.toBeNull();
    expect(dbFaq!.revision).toBe(0);
  });

  it('PATCH /admin/faqs/:id enforces strict If-Match matrix and updates updatedAt (D1)', async () => {
    const faq = await Faq.create({
      question: 'Do you offer 24/7 monitoring?',
      answer: 'Yes, our SOC operates 24/7.',
      scope: 'contact',
      order: 1,
      status: 'draft',
      revision: 0,
    });

    const initialUpdatedAt = faq.updatedAt.getTime();

    // 1. Missing If-Match -> 428
    const noIfMatch = await request(app)
      .patch(`/api/v1/admin/faqs/${faq._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ answer: 'Updated 24/7 answer.' });
    expect(noIfMatch.status).toBe(428);
    expect(noIfMatch.body.error.code).toBe(ErrorCodes.PRECONDITION_REQUIRED);

    // 2. Mismatch If-Match -> 409
    const mismatch = await request(app)
      .patch(`/api/v1/admin/faqs/${faq._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"999"')
      .send({ answer: 'Updated 24/7 answer.' });
    expect(mismatch.status).toBe(409);
    expect(mismatch.body.error.code).toBe(ErrorCodes.CONFLICT);

    // 3. Missing FAQ with valid ObjectId -> 404
    const nonExistentId = new Types.ObjectId().toString();
    const missing = await request(app)
      .patch(`/api/v1/admin/faqs/${nonExistentId}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ answer: 'Updated 24/7 answer.' });
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe(ErrorCodes.NOT_FOUND);

    await new Promise((resolve) => setTimeout(resolve, 15));

    // 4. Successful PATCH -> 200 with revision 1, new ETag, updatedAt changed
    const success = await request(app)
      .patch(`/api/v1/admin/faqs/${faq._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({
        answer: 'Yes, our Security Operations Center operates 24/7/365.',
        status: 'published',
      });
    expect(success.status).toBe(200);
    expect(success.headers.etag).toBe('"1"');
    expect(success.body.data.revision).toBe(1);
    expect(success.body.data.status).toBe('published');
    expect(new Date(success.body.data.updatedAt).getTime()).toBeGreaterThan(initialUpdatedAt);
    expect(revalidateMock).toHaveBeenCalledWith(['/contact']);
  });

  it('two parallel PATCHes with the same If-Match -> one 200 and one 409', async () => {
    const faq = await Faq.create({
      question: 'Parallel FAQ question?',
      answer: 'Initial parallel answer.',
      scope: 'company',
      order: 2,
      status: 'draft',
      revision: 0,
    });

    const [req1, req2] = await Promise.all([
      request(app)
        .patch(`/api/v1/admin/faqs/${faq._id}`)
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie)
        .set('X-CSRF-Token', csrfToken)
        .set('If-Match', '"0"')
        .send({ answer: 'Parallel Answer 1' }),
      request(app)
        .patch(`/api/v1/admin/faqs/${faq._id}`)
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie)
        .set('X-CSRF-Token', csrfToken)
        .set('If-Match', '"0"')
        .send({ answer: 'Parallel Answer 2' }),
    ]);

    const statuses = [req1.status, req2.status].sort();
    expect(statuses).toEqual([200, 409]);
  });

  it('PATCH /admin/faqs/:id revalidates both scopes when scope changes', async () => {
    const faq = await Faq.create({
      question: 'Scope change question?',
      answer: 'Scope change answer.',
      scope: 'home',
      order: 1,
      status: 'draft',
      revision: 0,
    });

    revalidateMock.mockClear();

    const patchRes = await request(app)
      .patch(`/api/v1/admin/faqs/${faq._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ scope: 'company' });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.scope).toBe('company');
    expect(revalidateMock).toHaveBeenCalledWith(expect.arrayContaining(['/', '/company']));
  });

  it('DELETE /admin/faqs/:id enforces If-Match matrix and deletes FAQ with revalidation', async () => {
    const faq = await Faq.create({
      question: 'Will this FAQ be deleted?',
      answer: 'Yes, during test execution.',
      scope: 'contact',
      order: 3,
      status: 'draft',
      revision: 0,
    });

    // 1. Missing If-Match -> 428
    const noIfMatch = await request(app)
      .delete(`/api/v1/admin/faqs/${faq._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken);
    expect(noIfMatch.status).toBe(428);

    // 2. Mismatch If-Match -> 409
    const mismatch = await request(app)
      .delete(`/api/v1/admin/faqs/${faq._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"5"');
    expect(mismatch.status).toBe(409);

    // 3. Successful DELETE -> 200
    const delRes = await request(app)
      .delete(`/api/v1/admin/faqs/${faq._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"');
    expect(delRes.status).toBe(200);
    expect(revalidateMock).toHaveBeenCalledWith(['/contact']);

    const inDb = await Faq.findById(faq._id);
    expect(inDb).toBeNull();

    // 4. Repeated DELETE -> 404
    const again = await request(app)
      .delete(`/api/v1/admin/faqs/${faq._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"');
    expect(again.status).toBe(404);
  });

  it('GET /admin/faqs returns FAQs ordered by order and filters by scope query', async () => {
    await Faq.create({
      question: 'Home FAQ 2',
      answer: 'Answer H2',
      scope: 'home',
      order: 2,
      status: 'draft',
      revision: 0,
    });
    await Faq.create({
      question: 'Home FAQ 1',
      answer: 'Answer H1',
      scope: 'home',
      order: 1,
      status: 'published',
      revision: 0,
    });
    await Faq.create({
      question: 'Company FAQ 1',
      answer: 'Answer C1',
      scope: 'company',
      order: 1,
      status: 'draft',
      revision: 0,
    });

    // 1. All FAQs
    const allRes = await request(app)
      .get('/api/v1/admin/faqs')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie);
    expect(allRes.status).toBe(200);
    expect(allRes.body.data.length).toBe(3);

    // 2. Filter by scope=home
    const homeRes = await request(app)
      .get('/api/v1/admin/faqs?scope=home')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie);
    expect(homeRes.status).toBe(200);
    expect(homeRes.body.data.length).toBe(2);
    expect(homeRes.body.data[0].question).toBe('Home FAQ 1');
    expect(homeRes.body.data[1].question).toBe('Home FAQ 2');

    // 3. Invalid scope query -> 400
    const badScope = await request(app)
      .get('/api/v1/admin/faqs?scope=invalid-scope')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie);
    expect(badScope.status).toBe(400);
    expect(badScope.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
  });

  it('records audit log entries for create, update, and delete', async () => {
    // 1. Create
    const createRes = await request(app)
      .post('/api/v1/admin/faqs')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({
        question: 'Audit FAQ question?',
        answer: 'Audit FAQ initial answer.',
        scope: 'home',
        order: 1,
      });
    expect(createRes.status).toBe(201);
    const faqId = createRes.body.data.id;

    const createLog = await AuditLog.findOne({
      entityType: 'Faq',
      entityId: faqId,
      action: 'faq.create',
    });
    expect(createLog).not.toBeNull();
    expect(String(createLog!.actor)).toBe(String(activeAdminUser._id));

    // 2. Update
    const updateRes = await request(app)
      .patch(`/api/v1/admin/faqs/${faqId}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ answer: 'Audit FAQ revised answer.' });
    expect(updateRes.status).toBe(200);

    const updateLog = await AuditLog.findOne({
      entityType: 'Faq',
      entityId: faqId,
      action: 'faq.update',
    });
    expect(updateLog).not.toBeNull();
    expect(updateLog!.changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'answer', to: 'Audit FAQ revised answer.' }),
      ]),
    );

    // 3. Delete
    const deleteRes = await request(app)
      .delete(`/api/v1/admin/faqs/${faqId}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"1"');
    expect(deleteRes.status).toBe(200);

    const deleteLog = await AuditLog.findOne({
      entityType: 'Faq',
      entityId: faqId,
      action: 'faq.delete',
    });
    expect(deleteLog).not.toBeNull();
  });
});
