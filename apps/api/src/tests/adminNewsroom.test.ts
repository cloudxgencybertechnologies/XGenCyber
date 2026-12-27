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
import { NewsItem } from '../models/NewsItem.js';
import { createSession, computeCsrfToken } from '../services/session.js';
import { getSessionCookieName } from '../lib/cookie.js';

describe('Admin Newsroom Management Routes (M12-5)', () => {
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
    await NewsItem.createIndexes();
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
    await NewsItem.deleteMany({});
    await dbHandle.connection.collection('auditlogs').deleteMany({});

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
      ipHash: 'ip-hash',
      userAgent: 'TestAgent',
    });

    authCookie = `${cookieName}=${sessionRes.sessionToken}`;
    csrfToken = computeCsrfToken(
      sessionRes.session.sessionIdHash,
      String(activeAdminUser._id),
      testEnv.SESSION_SECRET,
    );
  });

  it('requires authentication, origin, and CSRF token on mutating endpoints', async () => {
    const unauth = await request(app)
      .post('/api/v1/admin/newsroom')
      .set('Origin', adminOrigin)
      .send({});
    expect(unauth.status).toBe(401);

    const noCsrf = await request(app)
      .post('/api/v1/admin/newsroom')
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .send({
        title: 'Title',
        summary: 'Summary',
        category: 'vulnerability',
        sourceName: 'Source',
        sourceUrl: 'https://example.com/advisory',
      });
    expect(noCsrf.status).toBe(403);
  });

  it('creates a news item in draft status and prevents duplicate sourceUrl', async () => {
    const payload = {
      title: 'Critical Zero-Day in Gateway',
      summary: 'A remote code execution vulnerability was disclosed affecting gateways.',
      category: 'vulnerability',
      severity: 'critical',
      sourceName: 'Security Advisories',
      sourceUrl: 'https://example.com/advisory-gateway-zero-day',
      itemDate: new Date('2026-10-15T12:00:00Z').toISOString(),
    };

    const res = await request(app)
      .post('/api/v1/admin/newsroom')
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send(payload);

    expect(res.status).toBe(201);
    expect(res.body.data.slug).toMatch(/^critical-zero-day-in-gateway-[a-z0-9]{6}$/);
    expect(res.body.data.status).toBe('draft');
    expect(res.body.data.publishedAt).toBeNull();

    // Duplicate sourceUrl rejection
    const dupRes = await request(app)
      .post('/api/v1/admin/newsroom')
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({
        ...payload,
        title: 'Different Title Same Source',
      });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe(ErrorCodes.CONFLICT);
    expect(dupRes.body.error.message).toContain('source URL already exists');

    // Audit log verification
    const auditLogs = await dbHandle.connection
      .collection('auditlogs')
      .find({ action: 'newsroom.create' })
      .toArray();
    expect(auditLogs.length).toBe(1);
    expect(auditLogs[0].entityType).toBe('NewsItem');
  });

  it('updates a news item and checks duplicate sourceUrl against other items', async () => {
    const _item1 = await NewsItem.create({
      slug: 'item-one-a1b2c3',
      title: 'Item One',
      summary: 'Summary one',
      category: 'industry',
      sourceName: 'Source One',
      sourceUrl: 'https://source1.com/news',
      itemDate: new Date(),
      status: 'draft',
    });

    const item2 = await NewsItem.create({
      slug: 'item-two-d4e5f6',
      title: 'Item Two',
      summary: 'Summary two',
      category: 'industry',
      sourceName: 'Source Two',
      sourceUrl: 'https://source2.com/news',
      itemDate: new Date(),
      status: 'draft',
    });

    // Update item2 with item1's sourceUrl -> 409
    const dupUpdate = await request(app)
      .put(`/api/v1/admin/newsroom/${item2._id}`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({ sourceUrl: 'https://source1.com/news' });

    expect(dupUpdate.status).toBe(409);
    expect(dupUpdate.body.error.code).toBe(ErrorCodes.CONFLICT);

    // Update item2 with new unique title and summary -> 200
    const okUpdate = await request(app)
      .put(`/api/v1/admin/newsroom/${item2._id}`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({ title: 'Item Two Updated', summary: 'Updated summary text' });

    expect(okUpdate.status).toBe(200);
    expect(okUpdate.body.data.title).toBe('Item Two Updated');
  });

  it('enforces publish rules and records audit log & revalidates', async () => {
    const item = await NewsItem.create({
      slug: 'bracket-item-123456',
      title: 'Item with [COMPANY_NAME] placeholder',
      summary: 'Normal summary',
      category: 'research',
      sourceName: 'Research Lab',
      sourceUrl: 'https://research.org/report',
      itemDate: new Date(),
      status: 'draft',
    });

    // Publish fails because of bracket placeholder
    const failPublish = await request(app)
      .post(`/api/v1/admin/newsroom/${item._id}/publish`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken);

    expect(failPublish.status).toBe(400);
    expect(failPublish.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
    expect(failPublish.body.error.message).toContain('bracket placeholders');

    // Fix placeholder
    item.title = 'Real Title Without Placeholders';
    await item.save();

    const okPublish = await request(app)
      .post(`/api/v1/admin/newsroom/${item._id}/publish`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken);

    expect(okPublish.status).toBe(200);
    expect(okPublish.body.data.status).toBe('published');
    expect(okPublish.body.data.publishedAt).toBeTruthy();
    expect(revalidateMock).toHaveBeenCalledWith(['/', '/newsroom', '/sitemap.xml']);

    // Unpublish
    const unpublish = await request(app)
      .post(`/api/v1/admin/newsroom/${item._id}/unpublish`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken);

    expect(unpublish.status).toBe(200);
    expect(unpublish.body.data.status).toBe('draft');
  });

  it('deletes an item and revalidates if it was published', async () => {
    const item = await NewsItem.create({
      slug: 'to-delete-123456',
      title: 'To Delete',
      summary: 'Summary',
      category: 'exploit',
      sourceName: 'Source',
      sourceUrl: 'https://example.com/exploit',
      itemDate: new Date(),
      status: 'published',
      publishedAt: new Date(),
    });

    const res = await request(app)
      .delete(`/api/v1/admin/newsroom/${item._id}`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken);

    expect(res.status).toBe(200);
    expect(res.body.data.success).toBe(true);

    const fromDb = await NewsItem.findById(item._id);
    expect(fromDb).toBeNull();
    expect(revalidateMock).toHaveBeenCalledWith(['/', '/newsroom', '/sitemap.xml']);
  });

  it('rejects invalid sourceUrl on both create and update', async () => {
    const invalidCreate = await request(app)
      .post('/api/v1/admin/newsroom')
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({
        title: 'Title',
        summary: 'Summary',
        category: 'exploit',
        sourceName: 'Source',
        sourceUrl: 'javascript:alert(1)',
      });
    expect(invalidCreate.status).toBe(400);

    const item = await NewsItem.create({
      slug: 'valid-item-778899',
      title: 'Valid Item',
      summary: 'Summary',
      category: 'exploit',
      sourceName: 'Source',
      sourceUrl: 'https://valid.com/item',
      itemDate: new Date(),
      status: 'draft',
    });

    const invalidUpdate = await request(app)
      .put(`/api/v1/admin/newsroom/${item._id}`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({ sourceUrl: 'http://insecure.com/item' });
    expect(invalidUpdate.status).toBe(400);
  });
});
