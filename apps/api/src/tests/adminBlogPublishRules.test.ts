import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import type { Types } from 'mongoose';
import { ErrorCodes } from '@site/shared';
import { createApp } from '../app.js';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { mockTestEnv } from './testEnv.js';
import { User, type UserDocument } from '../models/User.js';
import { Session } from '../models/Session.js';
import { Post } from '../models/Post.js';
import { createSession, computeCsrfToken } from '../services/session.js';
import { getSessionCookieName } from '../lib/cookie.js';

describe('Admin Blog: Publish Rules and Slug Lock (M12-4 ITEM 7)', () => {
  let dbHandle: TestDatabaseHandle;
  const testEnv = { ...mockTestEnv, TRUST_PROXY_HOPS: 1 };
  let app: Express;
  let activeAdminUser: UserDocument;
  let authCookie: string;
  let csrfToken: string;
  const adminOrigin = testEnv.ADMIN_ORIGIN;
  const cookieName = getSessionCookieName(testEnv);

  beforeAll(async () => {
    dbHandle = await connectTestDatabase();
    await User.createIndexes();
    await Session.createIndexes();
    await Post.createIndexes();
  });

  afterAll(async () => {
    await dbHandle.dropAndClose();
  });

  beforeEach(async () => {
    app = createApp({ env: testEnv });
    await User.deleteMany({});
    await Session.deleteMany({});
    await Post.deleteMany({});

    activeAdminUser = await User.create({
      email: 'admin@example.com',
      name: 'Admin Writer',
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

  it('rejects publishing when title, excerpt, or body is empty or whitespace-only', async () => {
    // 1. Empty body
    const postEmptyBody = await Post.create({
      title: 'Valid Title',
      slug: 'valid-title-empty-body',
      excerpt: 'Valid excerpt.',
      body: '   ',
      category: 'security-insights',
      authorName: 'Admin',
      status: 'draft',
    });

    const pubRes1 = await request(app)
      .post(`/api/v1/admin/blog/${postEmptyBody._id}/publish`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({});
    expect(pubRes1.status).toBe(400);
    expect(pubRes1.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
    expect(pubRes1.body.error.message).toContain('required before publishing');

    // 2. Post with empty excerpt inserted directly
    const insertResult = await dbHandle.connection.collection('posts').insertOne({
      title: 'Valid Title',
      slug: 'valid-title-empty-excerpt',
      excerpt: '',
      body: 'Valid body.',
      category: 'security-insights',
      authorName: 'Admin',
      status: 'draft',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const pubRes2 = await request(app)
      .post(`/api/v1/admin/blog/${insertResult.insertedId}/publish`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({});
    expect(pubRes2.status).toBe(400);
    expect(pubRes2.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
    expect(pubRes2.body.error.message).toContain('required before publishing');
  });

  it('locks slug after publish so slug cannot be modified on published or previously published posts', async () => {
    const post = await Post.create({
      title: 'Initial Title',
      slug: 'locked-slug-post',
      excerpt: 'Initial excerpt.',
      body: 'Initial body.',
      category: 'guides',
      authorName: 'Admin',
      status: 'published',
      publishedAt: new Date(),
    });

    // Attempting to change slug on published post fails with 400 VALIDATION_ERROR
    const patchRes = await request(app)
      .patch(`/api/v1/admin/blog/${post._id}`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({ slug: 'new-unlocked-slug' });

    expect(patchRes.status).toBe(400);
    expect(patchRes.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
    expect(patchRes.body.error.message).toContain('Slug is immutable after first publish');

    // Verify slug remained unchanged in DB
    const refreshed = await Post.findById(post._id);
    expect(refreshed?.slug).toBe('locked-slug-post');
  });
});
