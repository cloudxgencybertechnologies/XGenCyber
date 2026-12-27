import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { Types } from 'mongoose';
import { createApp } from '../app.js';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { mockTestEnv } from './testEnv.js';
import { User, type UserDocument } from '../models/User.js';
import { Session } from '../models/Session.js';
import { Testimonial } from '../models/Testimonial.js';
import { createSession, computeCsrfToken } from '../services/session.js';
import { getSessionCookieName } from '../lib/cookie.js';

describe('Admin Testimonial Audit Logging & Update Featured Limit (M12-6)', () => {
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
    await Promise.all([User.createIndexes(), Session.createIndexes(), Testimonial.createIndexes()]);
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    app = createApp({ env: testEnv, revalidationClient: { revalidate: vi.fn().mockResolvedValue(undefined) } });
    await Promise.all([
      User.deleteMany({}),
      Session.deleteMany({}),
      Testimonial.deleteMany({}),
      dbHandle.connection.collection('auditlogs').deleteMany({}),
    ]);

    activeAdminUser = await User.create({
      email: 'admin_audit@example.com',
      name: 'Audit Curator',
      role: 'admin',
      passwordHash: 'dummyhash',
      isActive: true,
      mfa: { enabled: true, secretEnc: 'enc' },
    });

    const sessionRes = await createSession({
      userId: activeAdminUser._id as Types.ObjectId,
      stage: 'authenticated',
      ipHash: 'test-ip-hash',
      userAgent: 'test-agent',
    });
    authCookie = `${cookieName}=${sessionRes.sessionToken}`;
    csrfToken = computeCsrfToken(sessionRes.session.sessionIdHash, String(activeAdminUser._id), testEnv.SESSION_SECRET);
  });

  it('enforces maximum 3 featured limit on update (PATCH) of published testimonial', async () => {
    for (let i = 1; i <= 3; i++) {
      await Testimonial.create({
        quote: `Already published featured testimonial ${i} for quota check.`,
        authorName: `Existing Author ${i}`,
        authorRole: 'CISO',
        featured: true,
        status: 'published',
        publishedAt: new Date(),
        permissionConfirmed: true,
        permissionNote: 'Note',
      });
    }

    const nonFeaturedPublished = await Testimonial.create({
      quote: 'Published non-featured testimonial that admin will try to feature.',
      authorName: 'Target Author',
      authorRole: 'CTO',
      featured: false,
      status: 'published',
      publishedAt: new Date(),
      permissionConfirmed: true,
      permissionNote: 'Note',
    });

    const updateRes = await request(app)
      .patch(`/api/v1/admin/testimonials/${nonFeaturedPublished._id}`)
      .set('Cookie', authCookie)
      .set('x-csrf-token', csrfToken)
      .set('Origin', adminOrigin)
      .send({ featured: true });

    expect(updateRes.status).toBe(400);
    expect(updateRes.body.error.message).toContain('Cannot have more than 3 featured published testimonials');
  });

  it('records distinct audit logs for create, update, publish, unpublish, and delete with permission metadata', async () => {
    // 1. Create
    const createRes = await request(app)
      .post('/api/v1/admin/testimonials')
      .set('Cookie', authCookie)
      .set('x-csrf-token', csrfToken)
      .set('Origin', adminOrigin)
      .send({
        quote: 'High assurance penetration test delivered with clear evidence.',
        authorName: 'Alex North',
        authorRole: 'Head of Cyber',
        permissionConfirmed: false,
      });
    expect(createRes.status).toBe(201);
    const id = createRes.body.data.id;

    // 2. Update with permission change
    const updateRes = await request(app)
      .patch(`/api/v1/admin/testimonials/${id}`)
      .set('Cookie', authCookie)
      .set('x-csrf-token', csrfToken)
      .set('Origin', adminOrigin)
      .send({
        permissionConfirmed: true,
        permissionNote: 'Verified signed release letter REF-44',
      });
    expect(updateRes.status).toBe(200);

    // 3. Publish
    const pubRes = await request(app)
      .post(`/api/v1/admin/testimonials/${id}/publish`)
      .set('Cookie', authCookie)
      .set('x-csrf-token', csrfToken)
      .set('Origin', adminOrigin);
    expect(pubRes.status).toBe(200);

    // 4. Unpublish
    const unpubRes = await request(app)
      .post(`/api/v1/admin/testimonials/${id}/unpublish`)
      .set('Cookie', authCookie)
      .set('x-csrf-token', csrfToken)
      .set('Origin', adminOrigin);
    expect(unpubRes.status).toBe(200);

    // 5. Delete
    const deleteRes = await request(app)
      .delete(`/api/v1/admin/testimonials/${id}`)
      .set('Cookie', authCookie)
      .set('x-csrf-token', csrfToken)
      .set('Origin', adminOrigin);
    expect(deleteRes.status).toBe(200);

    const logs = await dbHandle.connection
      .collection('auditlogs')
      .find({ entityType: 'testimonial', entityId: id })
      .toArray();

    const actions = logs.map((l) => l['action']);
    expect(actions).toContain('testimonial_create');
    expect(actions).toContain('testimonial_update');
    expect(actions).toContain('testimonial_publish');
    expect(actions).toContain('testimonial_unpublish');
    expect(actions).toContain('testimonial_delete');

    // Verify permission change in update audit log
    const updateLog = logs.find((l) => l['action'] === 'testimonial_update');
    expect(updateLog).toBeDefined();
    const permChange = updateLog?.['changes']?.find((c: { field: string }) => c.field === 'permissionConfirmed');
    expect(permChange).toBeDefined();
    expect(permChange?.to).toBe(true);
  });
});
