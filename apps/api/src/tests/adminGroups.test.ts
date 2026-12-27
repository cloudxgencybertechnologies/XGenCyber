import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import { ErrorCodes } from '@site/shared';
import { createApp } from '../app.js';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
import { ServiceGroup } from '../models/ServiceGroup.js';
import { Service } from '../models/Service.js';
import { AuditLog } from '../models/AuditLog.js';
import type { Types } from 'mongoose';
import { mockTestEnv } from './testEnv.js';
import { computeCsrfToken, createSession } from '../services/session.js';
import { DUMMY_ARGON2_HASH } from '../lib/password.js';
import { getSessionCookieName } from '../lib/cookie.js';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';

describe('Admin Groups Routes (/api/v1/admin/groups)', () => {
  let dbHandle: TestDatabaseHandle;
  let app: ReturnType<typeof createApp>;
  let revalidateMock: ReturnType<typeof vi.fn>;
  let adminUser: InstanceType<typeof User>;
  let sessionToken: string;
  let csrfToken: string;

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    await ServiceGroup.createIndexes();
    await Service.createIndexes();
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    await Service.deleteMany({});
    await ServiceGroup.deleteMany({});
    await Session.deleteMany({});
    await User.deleteMany({});

    revalidateMock = vi.fn().mockResolvedValue(undefined);
    app = createApp({
      env: mockTestEnv,
      revalidationClient: { revalidate: revalidateMock },
    });

    adminUser = await User.create({
      email: 'admin@example.com',
      name: 'Admin Tester',
      role: 'admin',
      passwordHash: DUMMY_ARGON2_HASH,
      isActive: true,
      mfa: { enabled: true, secretEnc: 'enc-secret' },
    });

    const sessionRes = await createSession({
      userId: adminUser._id as Types.ObjectId,
      stage: 'authenticated',
      ipHash: 'test-ip-hash',
      userAgent: 'test-agent',
    });

    sessionToken = sessionRes.sessionToken;
    csrfToken = computeCsrfToken(
      sessionRes.session.sessionIdHash,
      String(adminUser._id),
      mockTestEnv.SESSION_SECRET,
    );
  });

  const cookieName = getSessionCookieName(mockTestEnv);
  const authHeader = () => ({
    Cookie: `${cookieName}=${sessionToken}`,
    Origin: mockTestEnv.ADMIN_ORIGIN,
  });

  it('rejects unauthenticated and missing CSRF requests', async () => {
    const unauth = await request(app).get('/api/v1/admin/groups');
    expect(unauth.status).toBe(401);
    expect(unauth.body.error.code).toBe(ErrorCodes.UNAUTHENTICATED);

    const noCsrf = await request(app)
      .post('/api/v1/admin/groups')
      .set(authHeader())
      .send({ name: 'Sec Group', slug: 'sec-group', category: 'security' });
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe(ErrorCodes.CSRF_INVALID);
  });

  it('creates and lists groups with pagination metadata and revision 0', async () => {
    const createRes = await request(app)
      .post('/api/v1/admin/groups')
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Assess & Advisory',
        slug: 'assess-advisory',
        category: 'security',
        order: 1,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.header['etag']).toBe('"0"');
    expect(createRes.body.data.revision).toBe(0);
    expect(createRes.body.data.name).toBe('Assess & Advisory');

    const listRes = await request(app).get('/api/v1/admin/groups').set(authHeader());
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.meta.total).toBe(1);

    // Audit log check
    const audit = await AuditLog.findOne({ action: 'group.create' });
    expect(audit).toBeDefined();
    expect(audit?.entityId).toBe(createRes.body.data.id);
  });

  it('rejects duplicate slug within the same category with 409', async () => {
    await ServiceGroup.create({
      name: 'Existing Group',
      slug: 'sec-ops',
      category: 'security',
      order: 1,
      revision: 0,
    });

    const dupRes = await request(app)
      .post('/api/v1/admin/groups')
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Duplicate Slug Group',
        slug: 'sec-ops',
        category: 'security',
        order: 2,
      });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe(ErrorCodes.CONFLICT);
  });

  it('updates group with If-Match concurrency token and increments revision', async () => {
    const group = await ServiceGroup.create({
      name: 'Old Name',
      slug: 'old-slug',
      category: 'security',
      order: 1,
      revision: 0,
    });

    // 1. Missing If-Match -> 428 PRECONDITION_REQUIRED
    const noIfMatch = await request(app)
      .patch(`/api/v1/admin/groups/${group._id}`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .send({ name: 'New Name' });
    expect(noIfMatch.status).toBe(428);
    expect(noIfMatch.body.error.code).toBe(ErrorCodes.PRECONDITION_REQUIRED);

    // 2. Stale If-Match -> 409 CONFLICT
    const staleIfMatch = await request(app)
      .patch(`/api/v1/admin/groups/${group._id}`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"5"')
      .send({ name: 'New Name' });
    expect(staleIfMatch.status).toBe(409);
    expect(staleIfMatch.body.error.code).toBe(ErrorCodes.CONFLICT);
    expect(staleIfMatch.body.error.message).toBe('Document has been modified');

    // 3. Correct If-Match -> 200, revision incremented to 1
    const okRes = await request(app)
      .patch(`/api/v1/admin/groups/${group._id}`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ name: 'New Name', order: 5 });
    expect(okRes.status).toBe(200);
    expect(okRes.header['etag']).toBe('"1"');
    expect(okRes.body.data.revision).toBe(1);
    expect(okRes.body.data.name).toBe('New Name');
    expect(okRes.body.data.order).toBe(5);

    // Revalidation webhook called for /services
    expect(revalidateMock).toHaveBeenCalledWith(['/', '/services']);
  });

  it('blocks slug change on group if referenced by any service (D9)', async () => {
    const group = await ServiceGroup.create({
      name: 'Core Security',
      slug: 'core-security',
      category: 'security',
      order: 1,
      revision: 0,
    });

    await Service.create({
      title: 'Vulnerability Assessment',
      slug: 'vuln-assessment',
      category: 'security',
      group: group._id,
      summary: 'Vulnerability assessment service exceeding twenty characters.',
      overview: ['Overview paragraph.'],
      iconKey: 'cloud',
      order: 1,
      status: 'draft',
      revision: 0,
    });

    const slugChangeRes = await request(app)
      .patch(`/api/v1/admin/groups/${group._id}`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ slug: 'new-core-slug' });

    expect(slugChangeRes.status).toBe(409);
    expect(slugChangeRes.body.error.code).toBe(ErrorCodes.CONFLICT);
  });

  it('blocks delete if group is referenced by any service, and deletes draft when not referenced', async () => {
    const group = await ServiceGroup.create({
      name: 'To Delete',
      slug: 'to-delete',
      category: 'security',
      order: 1,
      revision: 0,
    });

    const service = await Service.create({
      title: 'Active Service',
      slug: 'active-service',
      category: 'security',
      group: group._id,
      summary: 'Service referencing group exceeding twenty characters.',
      overview: ['Overview paragraph.'],
      iconKey: 'cloud',
      order: 1,
      status: 'draft',
      revision: 0,
    });

    // Blocked delete -> 409
    const blockedRes = await request(app)
      .delete(`/api/v1/admin/groups/${group._id}`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"');
    expect(blockedRes.status).toBe(409);
    expect(blockedRes.body.error.code).toBe(ErrorCodes.CONFLICT);

    // Remove referencing service
    await service.deleteOne();

    // Now delete succeeds
    const deleteRes = await request(app)
      .delete(`/api/v1/admin/groups/${group._id}`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"');
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.success).toBe(true);

    const inDb = await ServiceGroup.findById(group._id);
    expect(inDb).toBeNull();
  });

  it('handles simultaneous POSTs with the same category and slug returning exactly one 201 and one 409', async () => {
    const payload = {
      name: 'Concurrent Group',
      slug: 'concurrent-group',
      category: 'security',
      order: 1,
    };

    const [res1, res2] = await Promise.all([
      request(app)
        .post('/api/v1/admin/groups')
        .set(authHeader())
        .set('X-CSRF-Token', csrfToken)
        .send(payload),
      request(app)
        .post('/api/v1/admin/groups')
        .set(authHeader())
        .set('X-CSRF-Token', csrfToken)
        .send(payload),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([201, 409]);
    const conflictRes = res1.status === 409 ? res1 : res2;
    expect(conflictRes.body.error.code).toBe(ErrorCodes.CONFLICT);
  });

  it('allows slug change on group when not referenced by any service and slug is unique in category', async () => {
    const group = await ServiceGroup.create({
      name: 'Standalone Group',
      slug: 'standalone-group',
      category: 'security',
      order: 1,
      revision: 0,
    });

    const res = await request(app)
      .patch(`/api/v1/admin/groups/${group._id}`)
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ slug: 'updated-standalone-slug' });

    expect(res.status).toBe(200);
    expect(res.body.data.slug).toBe('updated-standalone-slug');
  });
});
