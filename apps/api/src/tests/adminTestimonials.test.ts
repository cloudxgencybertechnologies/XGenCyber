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
import { Testimonial } from '../models/Testimonial.js';
import { Service } from '../models/Service.js';
import { createSession, computeCsrfToken } from '../services/session.js';
import { getSessionCookieName } from '../lib/cookie.js';

describe('Admin Testimonial Management Routes (M12-6)', () => {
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
    await Promise.all([User.createIndexes(), Session.createIndexes(), Testimonial.createIndexes(), Service.createIndexes()]);
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    revalidateMock = vi.fn().mockResolvedValue(undefined);
    app = createApp({ env: testEnv, revalidationClient: { revalidate: revalidateMock } });
    await Promise.all([
      User.deleteMany({}),
      Session.deleteMany({}),
      Testimonial.deleteMany({}),
      Service.deleteMany({}),
      dbHandle.connection.collection('auditlogs').deleteMany({}),
    ]);

    activeAdminUser = await User.create({
      email: 'admin@example.com',
      name: 'Admin Curator',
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

    await Service.create({
      title: 'Cloud Penetration Testing',
      slug: 'cloud-penetration-testing',
      category: 'security',
      group: new Types.ObjectId(),
      iconKey: 'shield-check',
      summary: 'Comprehensive cloud penetration testing service overview.',
      overview: ['Overview paragraph with at least twenty characters of detail.'],
      status: 'published',
      order: 1,
      revision: 0,
      publishedAt: new Date(),
    });
  });

  it('enforces auth, CSRF, and Origin on admin testimonial routes', async () => {
    const unauthGet = await request(app).get('/api/v1/admin/testimonials');
    expect(unauthGet.status).toBe(401);
    expect(unauthGet.body.error.code).toBe(ErrorCodes.UNAUTHENTICATED);

    const wrongOrigin = await request(app)
      .post('/api/v1/admin/testimonials')
      .set('Cookie', authCookie)
      .set('x-csrf-token', csrfToken)
      .set('Origin', 'https://malicious.example.com')
      .send({});
    expect(wrongOrigin.status).toBe(403);
    expect(wrongOrigin.body.error.code).toBe(ErrorCodes.FORBIDDEN);

    const noCsrf = await request(app)
      .post('/api/v1/admin/testimonials')
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .send({});
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe(ErrorCodes.CSRF_INVALID);
  });

  it('creates, lists, updates, and deletes draft testimonials with audit logging', async () => {
    const createRes = await request(app)
      .post('/api/v1/admin/testimonials')
      .set('Cookie', authCookie)
      .set('x-csrf-token', csrfToken)
      .set('Origin', adminOrigin)
      .send({
        quote: 'Antigravity gave us absolute confidence before our compliance audit.',
        authorName: 'Jordan Lee',
        authorRole: 'Head of Compliance',
        organization: 'HealthSecure',
        anonymous: false,
        permissionConfirmed: true,
        permissionNote: 'Consent received by email 2026-10-18',
        sortOrder: 1,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.quote).toBe('Antigravity gave us absolute confidence before our compliance audit.');
    expect(createRes.body.data.permissionNote).toBe('Consent received by email 2026-10-18');
    const createdId = createRes.body.data.id;

    const listRes = await request(app).get('/api/v1/admin/testimonials').set('Cookie', authCookie);
    expect(listRes.status).toBe(200);
    expect(listRes.body.total).toBe(1);

    const updateRes = await request(app)
      .patch(`/api/v1/admin/testimonials/${createdId}`)
      .set('Cookie', authCookie)
      .set('x-csrf-token', csrfToken)
      .set('Origin', adminOrigin)
      .send({ authorRole: 'VP of Compliance' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.authorRole).toBe('VP of Compliance');

    const deleteRes = await request(app)
      .delete(`/api/v1/admin/testimonials/${createdId}`)
      .set('Cookie', authCookie)
      .set('x-csrf-token', csrfToken)
      .set('Origin', adminOrigin);
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.success).toBe(true);

    const postDeleteList = await request(app).get('/api/v1/admin/testimonials').set('Cookie', authCookie);
    expect(postDeleteList.body.total).toBe(0);

    const auditLogs = await dbHandle.connection.collection('auditlogs').find({ entityType: 'testimonial' }).toArray();
    expect(auditLogs.length).toBeGreaterThanOrEqual(3);
  });

  it('validates relatedServiceSlug and rejects non-existent service slugs', async () => {
    const resBad = await request(app)
      .post('/api/v1/admin/testimonials')
      .set('Cookie', authCookie)
      .set('x-csrf-token', csrfToken)
      .set('Origin', adminOrigin)
      .send({
        quote: 'Valid quote text with plenty of detailed feedback for testing.',
        authorName: 'Robin Good',
        authorRole: 'CTO',
        relatedServiceSlug: 'non-existent-service-slug',
        permissionConfirmed: true,
        permissionNote: 'Verified permission',
      });
    expect(resBad.status).toBe(400);
    expect(resBad.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
    expect(resBad.body.error.message).toContain('does not exist');

    const resGood = await request(app)
      .post('/api/v1/admin/testimonials')
      .set('Cookie', authCookie)
      .set('x-csrf-token', csrfToken)
      .set('Origin', adminOrigin)
      .send({
        quote: 'Valid quote text with plenty of detailed feedback for testing.',
        authorName: 'Robin Good',
        authorRole: 'CTO',
        relatedServiceSlug: 'cloud-penetration-testing',
        permissionConfirmed: true,
        permissionNote: 'Verified permission',
      });
    expect(resGood.status).toBe(201);
  });

  it('enforces maximum 3 featured published testimonials constraint', async () => {
    for (let i = 1; i <= 3; i++) {
      await Testimonial.create({
        quote: `Featured testimonial number ${i} praising technical excellence.`,
        authorName: `Author ${i}`,
        authorRole: 'Director',
        featured: true,
        status: 'published',
        publishedAt: new Date(),
        permissionConfirmed: true,
        permissionNote: 'Note',
      });
    }

    const create4th = await request(app)
      .post('/api/v1/admin/testimonials')
      .set('Cookie', authCookie)
      .set('x-csrf-token', csrfToken)
      .set('Origin', adminOrigin)
      .send({
        quote: 'Fourth featured quote should be rejected by the server rule.',
        authorName: 'Author 4',
        authorRole: 'Security Lead',
        featured: true,
        status: 'published',
        permissionConfirmed: true,
        permissionNote: 'Note',
      });
    expect(create4th.status).toBe(400);
    expect(create4th.body.error.message).toContain('Cannot have more than 3 featured published testimonials');

    const draft4th = await Testimonial.create({
      quote: 'Fourth draft featured quote created in draft mode successfully.',
      authorName: 'Author 4',
      authorRole: 'Security Lead',
      featured: true,
      status: 'draft',
      permissionConfirmed: true,
      permissionNote: 'Note',
    });

    const publish4th = await request(app)
      .post(`/api/v1/admin/testimonials/${draft4th._id}/publish`)
      .set('Cookie', authCookie)
      .set('x-csrf-token', csrfToken)
      .set('Origin', adminOrigin);
    expect(publish4th.status).toBe(400);
    expect(publish4th.body.error.message).toContain('Cannot have more than 3 featured published testimonials');
  });

  it('enforces publish readiness rules and triggers revalidation', async () => {
    const unconfirmed = await Testimonial.create({
      quote: 'Unconfirmed quote that owner has not yet secured permission for.',
      authorName: 'Unconfirmed Author',
      authorRole: 'Manager',
      status: 'draft',
      permissionConfirmed: false,
    });

    const pubFail = await request(app)
      .post(`/api/v1/admin/testimonials/${unconfirmed._id}/publish`)
      .set('Cookie', authCookie)
      .set('x-csrf-token', csrfToken)
      .set('Origin', adminOrigin);
    expect(pubFail.status).toBe(400);
    expect(pubFail.body.error.message).toContain('permission');

    await Testimonial.updateOne(
      { _id: unconfirmed._id },
      { permissionConfirmed: true, permissionNote: 'Signed written consent on file' },
    );

    const pubSuccess = await request(app)
      .post(`/api/v1/admin/testimonials/${unconfirmed._id}/publish`)
      .set('Cookie', authCookie)
      .set('x-csrf-token', csrfToken)
      .set('Origin', adminOrigin);
    expect(pubSuccess.status).toBe(200);
    expect(pubSuccess.body.data.status).toBe('published');
    expect(revalidateMock).toHaveBeenCalledWith(['/', '/testimonials', '/sitemap.xml']);

    revalidateMock.mockClear();
    const unpubRes = await request(app)
      .post(`/api/v1/admin/testimonials/${unconfirmed._id}/unpublish`)
      .set('Cookie', authCookie)
      .set('x-csrf-token', csrfToken)
      .set('Origin', adminOrigin);
    expect(unpubRes.status).toBe(200);
    expect(unpubRes.body.data.status).toBe('draft');
    expect(revalidateMock).toHaveBeenCalledWith(['/', '/testimonials', '/sitemap.xml']);
  });
});
