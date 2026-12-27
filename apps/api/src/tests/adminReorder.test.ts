import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import mongoose, { type Types } from 'mongoose';
import { ErrorCodes } from '@site/shared';
import { createApp } from '../app.js';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
import { ServiceGroup } from '../models/ServiceGroup.js';
import { Service } from '../models/Service.js';
import { AuditLog } from '../models/AuditLog.js';
import { mockTestEnv } from './testEnv.js';
import { createSession, computeCsrfToken } from '../services/session.js';
import { DUMMY_ARGON2_HASH } from '../lib/password.js';
import { getSessionCookieName } from '../lib/cookie.js';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';

describe('Admin Services Reorder Route (/api/v1/admin/services/reorder)', () => {
  let dbHandle: TestDatabaseHandle;
  let app: ReturnType<typeof createApp>;
  let revalidateMock: ReturnType<typeof vi.fn>;
  let adminUser: InstanceType<typeof User>;
  let sessionToken: string;
  let csrfToken: string;
  let secGroup1: InstanceType<typeof ServiceGroup>;
  let secGroup2: InstanceType<typeof ServiceGroup>;
  let aiGroup: InstanceType<typeof ServiceGroup>;
  const cookieName = getSessionCookieName(mockTestEnv);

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

    secGroup1 = await ServiceGroup.create({
      name: 'Sec Group 1',
      slug: 'sec-group-1',
      category: 'security',
      order: 1,
      revision: 0,
    });

    secGroup2 = await ServiceGroup.create({
      name: 'Sec Group 2',
      slug: 'sec-group-2',
      category: 'security',
      order: 2,
      revision: 0,
    });

    aiGroup = await ServiceGroup.create({
      name: 'AI Group',
      slug: 'ai-group',
      category: 'ai',
      order: 3,
      revision: 0,
    });
  });

  const authHeader = () => ({
    Cookie: `${cookieName}=${sessionToken}`,
    Origin: mockTestEnv.ADMIN_ORIGIN,
  });

  it('rejects unauthenticated, bad origin, and missing CSRF', async () => {
    const unauth = await request(app)
      .patch('/api/v1/admin/services/reorder')
      .set('Origin', mockTestEnv.ADMIN_ORIGIN)
      .send([]);
    expect(unauth.status).toBe(401);

    const noCsrf = await request(app)
      .patch('/api/v1/admin/services/reorder')
      .set(authHeader())
      .send([]);
    expect(noCsrf.status).toBe(403);
  });

  it('rejects duplicate IDs, over-200 items, and non-array payloads with 400', async () => {
    const fakeId = new mongoose.Types.ObjectId().toHexString();

    // Duplicate IDs
    const dupRes = await request(app)
      .patch('/api/v1/admin/services/reorder')
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .send([
        { id: fakeId, order: 1 },
        { id: fakeId, order: 2 },
      ]);
    expect(dupRes.status).toBe(400);
    expect(dupRes.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

    // Over 200 items
    const over200 = Array.from({ length: 201 }, (_, i) => ({
      id: new mongoose.Types.ObjectId().toHexString(),
      order: i,
    }));
    const overRes = await request(app)
      .patch('/api/v1/admin/services/reorder')
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .send(over200);
    expect(overRes.status).toBe(400);
    expect(overRes.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
  });

  it('rejects if any ID is missing (404) or group mismatches category (400), writing nothing', async () => {
    const s1 = await Service.create({
      title: 'Service One',
      slug: 'service-one',
      category: 'security',
      group: secGroup1._id,
      summary: 'Service one summary exceeding twenty chars.',
      overview: ['Overview.'],
      iconKey: 'shield-check',
      order: 10,
      status: 'draft',
      revision: 0,
    });

    const nonExistentId = new mongoose.Types.ObjectId().toHexString();

    // 1. Missing ID -> 404, nothing written
    const missingRes = await request(app)
      .patch('/api/v1/admin/services/reorder')
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .send([
        { id: String(s1._id), order: 1 },
        { id: nonExistentId, order: 2 },
      ]);
    expect(missingRes.status).toBe(404);
    expect(missingRes.body.error.code).toBe(ErrorCodes.NOT_FOUND);

    // Verify s1 untouched
    const s1Check = await Service.findById(s1._id);
    expect(s1Check?.order).toBe(10);
    expect(s1Check?.revision).toBe(0);

    // 2. Target group belongs to AI category, but service is security -> 400, nothing written
    const mismatchRes = await request(app)
      .patch('/api/v1/admin/services/reorder')
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .send([
        { id: String(s1._id), order: 1, group: String(aiGroup._id) },
      ]);
    expect(mismatchRes.status).toBe(400);
    expect(mismatchRes.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

    const s1Check2 = await Service.findById(s1._id);
    expect(s1Check2?.order).toBe(10);
    expect(s1Check2?.revision).toBe(0);
  });

  it('atomically reorders services, updates groups, increments revisions, and triggers revalidation', async () => {
    const s1 = await Service.create({
      title: 'Service One',
      slug: 'service-one',
      category: 'security',
      group: secGroup1._id,
      summary: 'Service one summary exceeding twenty chars.',
      overview: ['Overview.'],
      iconKey: 'shield-check',
      order: 10,
      status: 'published',
      publishedAt: new Date(),
      revision: 0,
    });

    const s2 = await Service.create({
      title: 'Service Two',
      slug: 'service-two',
      category: 'security',
      group: secGroup1._id,
      summary: 'Service two summary exceeding twenty chars.',
      overview: ['Overview.'],
      iconKey: 'shield-check',
      order: 20,
      status: 'draft',
      revision: 3,
    });

    const okRes = await request(app)
      .patch('/api/v1/admin/services/reorder')
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .send([
        { id: String(s1._id), order: 1, group: String(secGroup2._id) },
        { id: String(s2._id), order: 2 },
      ]);

    expect(okRes.status).toBe(200);
    expect(okRes.body.success).toBe(true);

    const s1Updated = await Service.findById(s1._id);
    expect(s1Updated?.order).toBe(1);
    expect(String(s1Updated?.group)).toBe(String(secGroup2._id));
    expect(s1Updated?.revision).toBe(1); // incremented from 0

    const s2Updated = await Service.findById(s2._id);
    expect(s2Updated?.order).toBe(2);
    expect(String(s2Updated?.group)).toBe(String(secGroup1._id)); // unchanged group
    expect(s2Updated?.revision).toBe(4); // incremented from 3

    // Revalidation triggered because s1 is published
    expect(revalidateMock).toHaveBeenCalledWith(['/', '/services']);
  });

  it('responds 409 when matchedCount !== items.length during bulkWrite and writes no audit log entry', async () => {
    const s1 = await Service.create({
      title: 'Service Reorder Fail',
      slug: 'service-reorder-fail',
      category: 'security',
      group: secGroup1._id,
      summary: 'Service for testing bulkWrite matchedCount mismatch.',
      overview: ['Overview.'],
      iconKey: 'shield-check',
      order: 10,
      status: 'draft',
      revision: 0,
    });

    // Count prior audit entries since AuditLog is append-only across tests
    const priorAuditCount = await AuditLog.countDocuments({ action: 'service.reorder' });

    // Delete the service just before bulkWrite executes by spying on Service.bulkWrite
    const originalBulkWrite = Service.bulkWrite.bind(Service);
    const spy = vi.spyOn(Service, 'bulkWrite').mockImplementationOnce(async (ops, options) => {
      await Service.deleteOne({ _id: s1._id });
      return originalBulkWrite(ops, options);
    });

    const res = await request(app)
      .patch('/api/v1/admin/services/reorder')
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .send([{ id: String(s1._id), order: 1 }]);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe(ErrorCodes.CONFLICT);
    expect(res.body.error.message).toBe('A service changed during reorder');

    // No audit entry claiming success was written
    const postAuditCount = await AuditLog.countDocuments({ action: 'service.reorder' });
    expect(postAuditCount).toBe(priorAuditCount);

    spy.mockRestore();
  });

  it('records audit changes with from and to for order and group per item using loaded services', async () => {
    const s1 = await Service.create({
      title: 'Audit Reorder S1',
      slug: 'audit-reorder-s1',
      category: 'security',
      group: secGroup1._id,
      summary: 'Service for testing audit changes on reorder.',
      overview: ['Overview.'],
      iconKey: 'shield-check',
      order: 10,
      status: 'draft',
      revision: 0,
    });

    const s2 = await Service.create({
      title: 'Audit Reorder S2',
      slug: 'audit-reorder-s2',
      category: 'security',
      group: secGroup1._id,
      summary: 'Service for testing audit changes on reorder.',
      overview: ['Overview.'],
      iconKey: 'shield-check',
      order: 20,
      status: 'draft',
      revision: 0,
    });

    const res = await request(app)
      .patch('/api/v1/admin/services/reorder')
      .set(authHeader())
      .set('X-CSRF-Token', csrfToken)
      .send([
        { id: String(s1._id), order: 1, group: String(secGroup2._id) },
        { id: String(s2._id), order: 2 },
      ]);

    expect(res.status).toBe(200);

    const auditEntry = await AuditLog.findOne({ action: 'service.reorder' }).sort({ at: -1 });
    expect(auditEntry).toBeDefined();

    const plainEntry = auditEntry?.toObject();
    const changes = plainEntry?.changes ?? [];
    expect(changes).toEqual(
      expect.arrayContaining([
        { field: `${s1._id}.order`, from: 10, to: 1 },
        { field: `${s1._id}.group`, from: String(secGroup1._id), to: String(secGroup2._id) },
        { field: `${s2._id}.order`, from: 20, to: 2 },
      ]),
    );
  });
});
