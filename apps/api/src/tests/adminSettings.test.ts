import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { createApp } from '../app.js';
import { mockTestEnv } from './testEnv.js';
import { User, Session, Setting, AuditLog, type UserDocument } from '../models/index.js';
import { hashPassword, defaultArgon2Config } from '../lib/password.js';
import { getSessionCookieName } from '../lib/cookie.js';
import { createSession, computeCsrfToken } from '../services/session.js';
import { ErrorCodes } from '@site/shared';

describe('ITEM C: Admin Settings Routes (GET /admin/settings, GET /:key, PUT /:key)', () => {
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
    await Setting.createIndexes();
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
    await Setting.deleteMany({});
    await dbHandle.connection.collection('auditlogs').deleteMany({});

    const passwordHash = await hashPassword('StrongAdminPass123!', defaultArgon2Config, '127.0.0.1');
    activeAdminUser = await User.create({
      email: 'admin@example.com',
      name: 'Admin User',
      passwordHash,
      role: 'admin',
      isActive: true,
      mfa: { enabled: true, secretEnc: 'secret', recoveryCodeHashes: [] },
      failedLoginCount: 0,
      lockedUntil: null,
      failedPasswordReauthCount: 0,
      passwordChangedAt: new Date(),
    });

    const sessionRes = await createSession({
      userId: activeAdminUser._id,
      stage: 'authenticated',
      ipHash: 'ip-hash',
      userAgent: 'TestBrowser',
    });

    authCookie = `${cookieName}=${sessionRes.sessionToken}`;
    csrfToken = computeCsrfToken(sessionRes.session.sessionIdHash, String(activeAdminUser._id), testEnv.SESSION_SECRET);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces 401 unauthenticated and 403 pending_mfa on settings routes', async () => {
    // 1. Unauthenticated
    const unauthList = await request(app).get('/api/v1/admin/settings').set('Origin', adminOrigin);
    expect(unauthList.status).toBe(401);
    expect(unauthList.body.error.code).toBe(ErrorCodes.UNAUTHENTICATED);

    const unauthDetail = await request(app).get('/api/v1/admin/settings/site.contact').set('Origin', adminOrigin);
    expect(unauthDetail.status).toBe(401);

    const unauthPut = await request(app)
      .put('/api/v1/admin/settings/site.contact')
      .set('Origin', adminOrigin)
      .send({ email: 'info@example.com' });
    expect(unauthPut.status).toBe(401);

    // 2. Pending MFA session
    const { sessionToken: pendingToken } = await createSession({
      userId: activeAdminUser._id,
      stage: 'pending_mfa',
      ipHash: 'ip-hash',
      userAgent: 'TestBrowser',
    });
    const pendingCookie = `${cookieName}=${pendingToken}`;

    const pendingList = await request(app)
      .get('/api/v1/admin/settings')
      .set('Origin', adminOrigin)
      .set('Cookie', pendingCookie);
    expect(pendingList.status).toBe(403);
    expect(['MFA_REQUIRED', 'FORBIDDEN']).toContain(pendingList.body.error.code);
  });

  it('enforces 403 CSRF and 403 Origin check on PUT /admin/settings/:key', async () => {
    // Missing CSRF token
    const noCsrf = await request(app)
      .put('/api/v1/admin/settings/site.contact')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .send({ email: 'info@example.com' });
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe(ErrorCodes.CSRF_INVALID);

    // Wrong Origin
    const wrongOrigin = await request(app)
      .put('/api/v1/admin/settings/site.contact')
      .set('Origin', 'https://attacker.com')
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'info@example.com' });
    expect(wrongOrigin.status).toBe(403);
    expect(wrongOrigin.body.error.code).toBe(ErrorCodes.FORBIDDEN);
  });

  it('GET /admin/settings returns all stored keys and omits corrupt values without failing', async () => {
    await Setting.create({
      key: 'site.contact',
      value: { email: 'contact@example.com', phone: '+123456789' },
      revision: 0,
    });
    await Setting.create({
      key: 'home.trustItems',
      value: ['Item1', 'Item2', 'Item3', 'Item4'],
      revision: 0,
    });
    // Corrupt value that fails schema (e.g. invalid array length for trustItems)
    await Setting.create({
      key: 'home.hero',
      value: { label: 'Invalid because missing headline and subtext' },
      revision: 0,
    });

    const res = await request(app)
      .get('/api/v1/admin/settings')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie);

    expect(res.status).toBe(200);
    expect(res.body.data['site.contact']).toEqual({ email: 'contact@example.com', phone: '+123456789' });
    expect(res.body.data['home.trustItems']).toEqual(['Item1', 'Item2', 'Item3', 'Item4']);
    expect(res.body.data['home.hero']).toBeUndefined(); // corrupt value omitted
  });

  it('GET /admin/settings/:key returns setting detail with ETag or 404', async () => {
    // Unknown key
    const unknownRes = await request(app)
      .get('/api/v1/admin/settings/nonexistent.key')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie);
    expect(unknownRes.status).toBe(400);

    // Missing key in DB
    const missingRes = await request(app)
      .get('/api/v1/admin/settings/site.contact')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie);
    expect(missingRes.status).toBe(404);

    // Existing key
    await Setting.create({
      key: 'site.contact',
      value: { email: 'test@example.com' },
      revision: 2,
    });

    const res = await request(app)
      .get('/api/v1/admin/settings/site.contact')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie);

    expect(res.status).toBe(200);
    expect(res.headers.etag).toBe('"2"');
    expect(res.body.data.key).toBe('site.contact');
    expect(res.body.data.revision).toBe(2);
    expect(res.body.data.value).toEqual({ email: 'test@example.com' });
  });

  it('PUT /admin/settings/:key creates a new setting (revision 0) and handles creation race with 409', async () => {
    // 1. First creation without If-Match -> 201 with revision 0
    const createRes = await request(app)
      .put('/api/v1/admin/settings/site.contact')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'first@example.com' });

    expect(createRes.status).toBe(201);
    expect(createRes.headers.etag).toBe('"0"');
    expect(createRes.body.data.revision).toBe(0);
    expect(createRes.body.data.value.email).toBe('first@example.com');

    // Clean up
    await Setting.deleteMany({});

    // 2. If-Match > 0 on missing setting -> 404
    const notFoundRes = await request(app)
      .put('/api/v1/admin/settings/site.contact')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"5"')
      .send({ email: 'fail@example.com' });
    expect(notFoundRes.status).toBe(404);

    // 3. First creation race: two parallel PUTs for missing key
    const [p1, p2] = await Promise.all([
      request(app)
        .put('/api/v1/admin/settings/site.social')
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie)
        .set('X-CSRF-Token', csrfToken)
        .send({ linkedin: 'https://linkedin.com/company/test-one' }),
      request(app)
        .put('/api/v1/admin/settings/site.social')
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie)
        .set('X-CSRF-Token', csrfToken)
        .send({ linkedin: 'https://linkedin.com/company/test-two' }),
    ]);

    const statuses = [p1.status, p2.status].sort();
    // Exactly one 201, and the other status in {409, 428}
    expect(statuses[0]).toBe(201);
    expect([409, 428]).toContain(statuses[1]);

    // Exactly ONE setting document exists afterwards with revision 0 and value from 201 response
    const winningRes = p1.status === 201 ? p1 : p2;
    const settingsInDb = await Setting.find({ key: 'site.social' });
    expect(settingsInDb).toHaveLength(1);
    expect(settingsInDb[0]?.revision).toBe(0);
    expect(settingsInDb[0]?.value).toEqual(winningRes.body.data.value);
  });

  it('PUT /admin/settings/:key returns 409 when duplicate-key error occurs during concurrent creation race', async () => {
    await Setting.deleteOne({ key: 'site.social' });

    // Simulate creation race: existence check sees no document, but another request inserts it before create() completes
    vi.spyOn(Setting, 'findOne').mockImplementationOnce(async () => {
      await Setting.collection.insertOne({
        key: 'site.social',
        value: { linkedin: 'https://linkedin.com/company/other' },
        revision: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      return null;
    });

    const res = await request(app)
      .put('/api/v1/admin/settings/site.social')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ linkedin: 'https://linkedin.com/company/mine' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe(ErrorCodes.CONFLICT);
    expect(res.body.error.message).toBe('Setting was created concurrently');
  });

  it('PUT /admin/settings/:key returns 428 when updating an existing setting without revision / If-Match header', async () => {
    await Setting.deleteOne({ key: 'site.social' });
    await Setting.create({
      key: 'site.social',
      value: { linkedin: 'https://linkedin.com/company/existing' },
      revision: 0,
    });

    const res = await request(app)
      .put('/api/v1/admin/settings/site.social')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ linkedin: 'https://linkedin.com/company/updated' });

    expect(res.status).toBe(428);
    expect(res.body.error.code).toBe(ErrorCodes.PRECONDITION_REQUIRED);
    expect(res.body.error.message).toContain('If-Match header is required');
  });

  it('PUT /admin/settings/:key enforces strict If-Match matrix and atomic revision update on existing setting', async () => {
    await Setting.create({
      key: 'site.contact',
      value: { email: 'initial@example.com' },
      revision: 1,
    });

    // 1. Missing If-Match -> 428
    const noIfMatch = await request(app)
      .put('/api/v1/admin/settings/site.contact')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'new@example.com' });
    expect(noIfMatch.status).toBe(428);
    expect(noIfMatch.body.error.code).toBe(ErrorCodes.PRECONDITION_REQUIRED);

    // 2. Mismatched If-Match -> 409
    const mismatch = await request(app)
      .put('/api/v1/admin/settings/site.contact')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ email: 'new@example.com' });
    expect(mismatch.status).toBe(409);
    expect(mismatch.body.error.code).toBe(ErrorCodes.CONFLICT);

    // 3. Matching If-Match -> 200 with revision 2
    const success = await request(app)
      .put('/api/v1/admin/settings/site.contact')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"1"')
      .send({ email: 'new@example.com' });
    expect(success.status).toBe(200);
    expect(success.headers.etag).toBe('"2"');
    expect(success.body.data.revision).toBe(2);
    expect(success.body.data.value.email).toBe('new@example.com');

    // 4. Two parallel PUTs with same If-Match "2" -> one 200, one 409
    const [put1, put2] = await Promise.all([
      request(app)
        .put('/api/v1/admin/settings/site.contact')
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie)
        .set('X-CSRF-Token', csrfToken)
        .set('If-Match', '"2"')
        .send({ email: 'update1@example.com' }),
      request(app)
        .put('/api/v1/admin/settings/site.contact')
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie)
        .set('X-CSRF-Token', csrfToken)
        .set('If-Match', '"2"')
        .send({ email: 'update2@example.com' }),
    ]);

    const parallelStatuses = [put1.status, put2.status];
    expect(parallelStatuses).toContain(200);
    expect(parallelStatuses).toContain(409);
  });

  it('rejects forbidden extra fields (key, revision) and invalid schemas in PUT body', async () => {
    // Body containing key or revision
    const extraKey = await request(app)
      .put('/api/v1/admin/settings/site.contact')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'valid@example.com', key: 'site.contact' });
    expect(extraKey.status).toBe(400);

    const extraRev = await request(app)
      .put('/api/v1/admin/settings/site.contact')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'valid@example.com', revision: 99 });
    expect(extraRev.status).toBe(400);

    // Invalid email format
    const invalidEmail = await request(app)
      .put('/api/v1/admin/settings/site.contact')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'not-an-email' });
    expect(invalidEmail.status).toBe(400);
  });

  it('site.notifications is admin-editable but never exposed in public GET /settings', async () => {
    // Admin creates site.notifications
    const putRes = await request(app)
      .put('/api/v1/admin/settings/site.notifications')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ leadRecipients: ['leads@example.com'] });
    expect(putRes.status).toBe(201);

    // Admin can view it
    const adminGet = await request(app)
      .get('/api/v1/admin/settings/site.notifications')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie);
    expect(adminGet.status).toBe(200);
    expect(adminGet.body.data.value.leadRecipients).toEqual(['leads@example.com']);

    // Public /api/v1/public/settings never returns site.notifications
    const publicGet = await request(app).get('/api/v1/public/settings');
    expect(publicGet.status).toBe(200);
    expect(publicGet.body.data['site.notifications']).toBeUndefined();
  });

  it('records audit log and triggers revalidation on PUT /admin/settings/:key', async () => {
    const res = await request(app)
      .put('/api/v1/admin/settings/site.contact')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'audited@example.com' });
    expect(res.status).toBe(201);

    // AuditLog entry exists for create
    const createLog = await AuditLog.findOne({
      entityType: 'Setting',
      entityId: 'site.contact',
      action: 'setting.create',
    });
    expect(createLog).not.toBeNull();
    expect(String(createLog!.actor)).toBe(String(activeAdminUser._id));

    // Revalidation was called for / and /contact
    expect(revalidateMock).toHaveBeenCalledWith(['/', '/contact']);

    // Now update existing setting
    const updateRes = await request(app)
      .put('/api/v1/admin/settings/site.contact')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ email: 'updated-audit@example.com' });
    expect(updateRes.status).toBe(200);

    const updateLog = await AuditLog.findOne({
      entityType: 'Setting',
      entityId: 'site.contact',
      action: 'setting.update',
    });
    expect(updateLog).not.toBeNull();
    expect(String(updateLog!.actor)).toBe(String(activeAdminUser._id));
  });

  describe('Corrupt Setting Recovery (D2)', () => {
    it('corrupt value returns 200 with corrupted: true and ETag, and PUT with that If-Match repairs it', async () => {
      // 1. Manually insert a corrupt setting document directly into the database
      await Setting.create({
        key: 'site.contact',
        value: { email: 'not-a-valid-email', invalidField: 999 },
        revision: 5,
        updatedBy: activeAdminUser._id,
      });

      // 2. GET /admin/settings/:key returns 200 with { data: { key, value, revision, corrupted: true } } and ETag
      const getRes = await request(app)
        .get('/api/v1/admin/settings/site.contact')
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie);

      expect(getRes.status).toBe(200);
      expect(getRes.headers['etag']).toBe('"5"');
      expect(getRes.body.data).toEqual({
        key: 'site.contact',
        value: { email: 'not-a-valid-email', invalidField: 999 },
        revision: 5,
        corrupted: true,
      });

      // 3. PUT /admin/settings/:key with If-Match: '"5"' repairs the corrupted setting
      const putRes = await request(app)
        .put('/api/v1/admin/settings/site.contact')
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie)
        .set('X-CSRF-Token', csrfToken)
        .set('If-Match', '"5"')
        .send({ email: 'fixed@example.com' });

      expect(putRes.status).toBe(200);
      expect(putRes.headers['etag']).toBe('"6"');
      expect(putRes.body.data.key).toBe('site.contact');
      expect(putRes.body.data.value).toEqual({ email: 'fixed@example.com' });
      expect(putRes.body.data.revision).toBe(6);
      expect(putRes.body.data.corrupted).toBeUndefined();

      // 4. Verify that subsequent GET returns the valid setting without corrupted field
      const validGet = await request(app)
        .get('/api/v1/admin/settings/site.contact')
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie);

      expect(validGet.status).toBe(200);
      expect(validGet.headers['etag']).toBe('"6"');
      expect(validGet.body.data.corrupted).toBeUndefined();
      expect(validGet.body.data.value).toEqual({ email: 'fixed@example.com' });
    });
  });
});
