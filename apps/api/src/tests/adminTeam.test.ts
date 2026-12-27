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
import { TeamMember } from '../models/TeamMember.js';
import { AuditLog } from '../models/AuditLog.js';
import { createSession, computeCsrfToken } from '../services/session.js';
import { getSessionCookieName } from '../lib/cookie.js';
import { deriveTeamInitials } from '../lib/mappers.js';

describe('ITEM D: Admin Team Routes (GET, POST, PATCH, DELETE /admin/team)', () => {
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
    await TeamMember.createIndexes();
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
    await TeamMember.deleteMany({});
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

  it('enforces 401 unauthenticated and 403 pending_mfa on team routes', async () => {
    // 1. Unauthenticated
    const getRes = await request(app).get('/api/v1/admin/team').set('Origin', adminOrigin);
    expect(getRes.status).toBe(401);
    expect(getRes.body.error.code).toBe(ErrorCodes.UNAUTHENTICATED);

    const postRes = await request(app)
      .post('/api/v1/admin/team')
      .set('Origin', adminOrigin)
      .send({ name: 'Ada Lovelace', roleTitle: 'Engineer', bio: 'Pioneer' });
    expect(postRes.status).toBe(401);

    const dummyId = new Types.ObjectId().toString();
    const patchRes = await request(app)
      .patch(`/api/v1/admin/team/${dummyId}`)
      .set('Origin', adminOrigin)
      .send({ name: 'Ada Lovelace' });
    expect(patchRes.status).toBe(401);

    const deleteRes = await request(app)
      .delete(`/api/v1/admin/team/${dummyId}`)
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
      .get('/api/v1/admin/team')
      .set('Origin', adminOrigin)
      .set('Cookie', pendingCookie);
    expect(pendingGet.status).toBe(403);
    expect(pendingGet.body.error.code).toBe(ErrorCodes.MFA_REQUIRED);
  });

  it('enforces 403 CSRF and 403 Origin on mutating team routes (POST, PATCH, DELETE)', async () => {
    const dummyId = new Types.ObjectId().toString();

    // 1. POST without CSRF
    const noCsrfPost = await request(app)
      .post('/api/v1/admin/team')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .send({ name: 'Ada Lovelace', roleTitle: 'Engineer', bio: 'Pioneer' });
    expect(noCsrfPost.status).toBe(403);
    expect(noCsrfPost.body.error.code).toBe(ErrorCodes.CSRF_INVALID);

    // 2. POST without Origin
    const noOriginPost = await request(app)
      .post('/api/v1/admin/team')
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ name: 'Ada Lovelace', roleTitle: 'Engineer', bio: 'Pioneer' });
    expect(noOriginPost.status).toBe(403);
    expect(noOriginPost.body.error.code).toBe(ErrorCodes.FORBIDDEN);

    // 3. PATCH without CSRF
    const noCsrfPatch = await request(app)
      .patch(`/api/v1/admin/team/${dummyId}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('If-Match', '"0"')
      .send({ name: 'Ada Lovelace' });
    expect(noCsrfPatch.status).toBe(403);
    expect(noCsrfPatch.body.error.code).toBe(ErrorCodes.CSRF_INVALID);

    // 4. DELETE without Origin
    const noOriginDelete = await request(app)
      .delete(`/api/v1/admin/team/${dummyId}`)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"');
    expect(noOriginDelete.status).toBe(403);
    expect(noOriginDelete.body.error.code).toBe(ErrorCodes.FORBIDDEN);
  });

  it('POST /admin/team creates team member with revision 0, server-derived initials (D3), and revalidates /company', async () => {
    const res = await request(app)
      .post('/api/v1/admin/team')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Ada Lovelace',
        roleTitle: 'Chief Mathematician',
        bio: 'First computer programmer with notable achievements in analytical algorithms.',
        credentials: ['CISSP', 'MSc'],
        order: 1,
      });

    expect(res.status).toBe(201);
    expect(res.headers.etag).toBe('"0"');
    expect(res.body.data.revision).toBe(0);
    expect(res.body.data.initials).toBe('AL');
    expect(res.body.data.name).toBe('Ada Lovelace');
    expect(res.body.data.status).toBe('draft');
    expect(revalidateMock).toHaveBeenCalledWith(['/company']);

    // Check DB
    const dbMember = await TeamMember.findById(res.body.data.id);
    expect(dbMember).not.toBeNull();
    expect(dbMember!.initials).toBe('AL');
    expect(dbMember!.revision).toBe(0);
  });

  it('derives team initials server-side with Unicode test vectors (D3)', () => {
    expect(deriveTeamInitials('Ada Lovelace')).toBe('AL');
    expect(deriveTeamInitials('Madonna')).toBe('M');
    expect(deriveTeamInitials('élan vital')).toBe('ÉV');
    expect(deriveTeamInitials('  a   b  c ')).toBe('AB');
    expect(deriveTeamInitials('👩‍💻 Hacker')).toBe('👩H');
  });

  it('PATCH /admin/team/:id enforces strict If-Match matrix and updates updatedAt (D1)', async () => {
    const member = await TeamMember.create({
      name: 'Grace Hopper',
      roleTitle: 'Rear Admiral',
      bio: 'Pioneer of computer programming and compiler development.',
      initials: 'GH',
      order: 1,
      status: 'draft',
      revision: 0,
    });

    const initialUpdatedAt = member.updatedAt.getTime();

    // 1. Missing If-Match -> 428
    const noIfMatch = await request(app)
      .patch(`/api/v1/admin/team/${member._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ roleTitle: 'Updated Role' });
    expect(noIfMatch.status).toBe(428);
    expect(noIfMatch.body.error.code).toBe(ErrorCodes.PRECONDITION_REQUIRED);

    // 2. Mismatch If-Match -> 409
    const mismatch = await request(app)
      .patch(`/api/v1/admin/team/${member._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"999"')
      .send({ roleTitle: 'Updated Role' });
    expect(mismatch.status).toBe(409);
    expect(mismatch.body.error.code).toBe(ErrorCodes.CONFLICT);

    // 3. Missing member with valid ObjectId -> 404
    const nonExistentId = new Types.ObjectId().toString();
    const missing = await request(app)
      .patch(`/api/v1/admin/team/${nonExistentId}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ roleTitle: 'Updated Role' });
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe(ErrorCodes.NOT_FOUND);

    // Wait slightly to ensure updatedAt timestamp changes
    await new Promise((resolve) => setTimeout(resolve, 15));

    // 4. Successful PATCH -> 200 with revision 1, new ETag, updatedAt changed
    const success = await request(app)
      .patch(`/api/v1/admin/team/${member._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({
        roleTitle: 'Admiral of the Fleet',
        status: 'published',
      });
    expect(success.status).toBe(200);
    expect(success.headers.etag).toBe('"1"');
    expect(success.body.data.revision).toBe(1);
    expect(success.body.data.status).toBe('published');
    expect(new Date(success.body.data.updatedAt).getTime()).toBeGreaterThan(initialUpdatedAt);
    expect(revalidateMock).toHaveBeenCalledWith(['/company']);
  });

  it('two parallel PATCHes with the same If-Match -> one 200 and one 409', async () => {
    const member = await TeamMember.create({
      name: 'Alan Turing',
      roleTitle: 'Mathematician',
      bio: 'Father of modern computing and theoretical computer science.',
      initials: 'AT',
      order: 2,
      status: 'draft',
      revision: 0,
    });

    const [req1, req2] = await Promise.all([
      request(app)
        .patch(`/api/v1/admin/team/${member._id}`)
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie)
        .set('X-CSRF-Token', csrfToken)
        .set('If-Match', '"0"')
        .send({ roleTitle: 'Parallel Role 1' }),
      request(app)
        .patch(`/api/v1/admin/team/${member._id}`)
        .set('Origin', adminOrigin)
        .set('Cookie', authCookie)
        .set('X-CSRF-Token', csrfToken)
        .set('If-Match', '"0"')
        .send({ roleTitle: 'Parallel Role 2' }),
    ]);

    const statuses = [req1.status, req2.status].sort();
    expect(statuses).toEqual([200, 409]);
  });

  it('PATCH /admin/team/:id recomputes initials when name changes', async () => {
    const member = await TeamMember.create({
      name: 'Katherine Johnson',
      roleTitle: 'Physicist',
      bio: 'Calculated orbital mechanics for NASA spaceflights.',
      initials: 'KJ',
      order: 3,
      status: 'draft',
      revision: 0,
    });

    const patchRes = await request(app)
      .patch(`/api/v1/admin/team/${member._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ name: 'Katherine Goble Johnson' });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.name).toBe('Katherine Goble Johnson');
    // First two words "Katherine Goble" -> "KG"
    expect(patchRes.body.data.initials).toBe('KG');
  });

  it('DELETE /admin/team/:id enforces If-Match matrix and deletes member', async () => {
    const member = await TeamMember.create({
      name: 'Claude Shannon',
      roleTitle: 'Mathematician',
      bio: 'Father of information theory.',
      initials: 'CS',
      order: 4,
      status: 'draft',
      revision: 0,
    });

    // 1. Missing If-Match -> 428
    const noIfMatch = await request(app)
      .delete(`/api/v1/admin/team/${member._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken);
    expect(noIfMatch.status).toBe(428);

    // 2. Mismatch If-Match -> 409
    const mismatch = await request(app)
      .delete(`/api/v1/admin/team/${member._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"5"');
    expect(mismatch.status).toBe(409);

    // 3. Successful DELETE -> 200
    const delRes = await request(app)
      .delete(`/api/v1/admin/team/${member._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"');
    expect(delRes.status).toBe(200);
    expect(revalidateMock).toHaveBeenCalledWith(['/company']);

    const inDb = await TeamMember.findById(member._id);
    expect(inDb).toBeNull();

    // 4. Repeated DELETE -> 404
    const again = await request(app)
      .delete(`/api/v1/admin/team/${member._id}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"');
    expect(again.status).toBe(404);
  });

  it('GET /admin/team returns list of all team members ordered by order', async () => {
    await TeamMember.create({
      name: 'Person B',
      roleTitle: 'Title B',
      bio: 'Bio B with sufficient length for validation.',
      initials: 'PB',
      order: 2,
      status: 'draft',
      revision: 0,
    });
    await TeamMember.create({
      name: 'Person A',
      roleTitle: 'Title A',
      bio: 'Bio A with sufficient length for validation.',
      initials: 'PA',
      order: 1,
      status: 'published',
      revision: 0,
    });

    const res = await request(app)
      .get('/api/v1/admin/team')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie);

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(2);
    expect(res.body.data[0].name).toBe('Person A');
    expect(res.body.data[1].name).toBe('Person B');
  });

  it('records audit log entries for create, update, and delete', async () => {
    // 1. Create
    const createRes = await request(app)
      .post('/api/v1/admin/team')
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Margaret Hamilton',
        roleTitle: 'Software Engineering Director',
        bio: 'Led software development for NASA Apollo program.',
        order: 1,
      });
    expect(createRes.status).toBe(201);
    const memberId = createRes.body.data.id;

    const createLog = await AuditLog.findOne({
      entityType: 'TeamMember',
      entityId: memberId,
      action: 'team.create',
    });
    expect(createLog).not.toBeNull();
    expect(String(createLog!.actor)).toBe(String(activeAdminUser._id));

    // 2. Update
    const updateRes = await request(app)
      .patch(`/api/v1/admin/team/${memberId}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"0"')
      .send({ roleTitle: 'Director Emerita' });
    expect(updateRes.status).toBe(200);

    const updateLog = await AuditLog.findOne({
      entityType: 'TeamMember',
      entityId: memberId,
      action: 'team.update',
    });
    expect(updateLog).not.toBeNull();
    expect(updateLog!.changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'roleTitle', to: 'Director Emerita' }),
      ]),
    );

    // 3. Delete
    const deleteRes = await request(app)
      .delete(`/api/v1/admin/team/${memberId}`)
      .set('Origin', adminOrigin)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrfToken)
      .set('If-Match', '"1"');
    expect(deleteRes.status).toBe(200);

    const deleteLog = await AuditLog.findOne({
      entityType: 'TeamMember',
      entityId: memberId,
      action: 'team.delete',
    });
    expect(deleteLog).not.toBeNull();
  });
});
