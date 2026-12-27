import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { Types } from 'mongoose';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ErrorCodes } from '@site/shared';
import { createApp } from '../app.js';
import { connectTestDatabase, type TestDatabaseHandle } from './testDb.js';
import { mockTestEnv } from './testEnv.js';
import { User, type UserDocument } from '../models/User.js';
import { Session } from '../models/Session.js';
import { Post } from '../models/Post.js';
import { createSession, computeCsrfToken } from '../services/session.js';
import { getSessionCookieName } from '../lib/cookie.js';
import { buildSyntheticPng, buildSyntheticJpeg } from './galleryTestHelpers.js';

describe('Admin Blog Management Routes (M12-4)', () => {
  let dbHandle: TestDatabaseHandle;
  const tempUploads = path.join(os.tmpdir(), `test-blog-uploads-${Date.now()}`);
  const testEnv = { ...mockTestEnv, TRUST_PROXY_HOPS: 1, UPLOADS_DIR: tempUploads };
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
    await Post.createIndexes();
  });

  afterAll(async () => {
    try {
      if (fs.existsSync(tempUploads)) {
        fs.rmSync(tempUploads, { recursive: true, force: true });
      }
    } catch {
      // ignore cleanup
    }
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
    await Post.deleteMany({});
    await dbHandle.connection.collection('auditlogs').deleteMany({});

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

  it('requires authentication, origin, and CSRF token on mutating endpoints', async () => {
    const unauthRes = await request(app)
      .post('/api/v1/admin/blog')
      .set('Origin', adminOrigin)
      .send({ title: 'Unauth Post', excerpt: 'Excerpt', body: 'Body', category: 'security-insights' });
    expect(unauthRes.status).toBe(401);

    const noCsrfRes = await request(app)
      .post('/api/v1/admin/blog')
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .send({ title: 'No CSRF Post', excerpt: 'Excerpt', body: 'Body', category: 'security-insights' });
    expect(noCsrfRes.status).toBe(403);
  });

  it('creates a blog post in draft status with default author name and prevents duplicate slugs', async () => {
    const res = await request(app)
      .post('/api/v1/admin/blog')
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({
        title: 'Zero Trust Architecture Guide',
        slug: 'zero-trust-architecture-guide',
        excerpt: 'A comprehensive guide to adopting Zero Trust in modern networks.',
        body: '## Overview\nZero Trust architecture is an enterprise security model.',
        category: 'security-insights',
        tags: ['zero-trust', 'network-security'],
      });

    expect(res.status).toBe(201);
    expect(res.body.data.slug).toBe('zero-trust-architecture-guide');
    expect(res.body.data.status).toBe('draft');
    expect(res.body.data.authorName).toBe('Admin Writer');
    expect(res.body.data.tags).toEqual(['zero-trust', 'network-security']);

    const dupRes = await request(app)
      .post('/api/v1/admin/blog')
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({
        title: 'Another Zero Trust Post',
        slug: 'zero-trust-architecture-guide',
        excerpt: 'Another excerpt.',
        body: 'Body text.',
        category: 'security-insights',
      });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe(ErrorCodes.CONFLICT);
  });

  it('rejects publishing when content contains bracket placeholders', async () => {
    const post = await Post.create({
      title: 'Our [COMPANY_NAME] Cloud Offerings',
      slug: 'our-company-cloud-offerings',
      excerpt: 'Read about our services starting at [PRICE].',
      body: '## Details\nContact [EMAIL] for inquiries.',
      category: 'company-news',
      authorName: 'Admin Writer',
      status: 'draft',
    });

    const pubRes = await request(app)
      .post(`/api/v1/admin/blog/${post._id}/publish`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({});

    expect(pubRes.status).toBe(400);
    expect(pubRes.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);
    expect(pubRes.body.error.message).toContain('placeholder');
  });

  it('handles cover image upload with magic bytes, alt text, and cleans up old file on replace', async () => {
    const post = await Post.create({
      title: 'Guide to Web Security',
      slug: 'guide-to-web-security',
      excerpt: 'Learn the essentials of web application security.',
      body: '## Web App Security\nHere is how to secure applications.',
      category: 'guides',
      authorName: 'Admin Writer',
      status: 'draft',
    });

    const fakeSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><circle r="10"/></svg>');
    const svgRes = await request(app)
      .post(`/api/v1/admin/blog/${post._id}/cover?alt=Web+Security+Cover`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .attach('file', fakeSvg, 'image.svg');
    expect(svgRes.status).toBe(400);

    const validPng = buildSyntheticPng(400, 300);
    const noAltRes = await request(app)
      .post(`/api/v1/admin/blog/${post._id}/cover`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .attach('file', validPng, 'cover.png');
    expect(noAltRes.status).toBe(400);
    expect(noAltRes.body.error.message).toContain('Alt text');

    const pngRes = await request(app)
      .post(`/api/v1/admin/blog/${post._id}/cover?alt=Web+Security+Cover`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .attach('file', validPng, 'cover.png');
    expect(pngRes.status).toBe(200);
    expect(pngRes.body.data.coverImage.mime).toBe('image/png');
    expect(pngRes.body.data.coverImage.alt).toBe('Web Security Cover');
    const firstStoredName = pngRes.body.data.coverImage.storedName;

    const validJpg = buildSyntheticJpeg({ width: 400, height: 300 });
    const replaceRes = await request(app)
      .post(`/api/v1/admin/blog/${post._id}/cover?alt=Updated+JPEG+Cover`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .attach('file', validJpg, 'replacement.jpg');
    expect(replaceRes.status).toBe(200);
    expect(replaceRes.body.data.coverImage.mime).toBe('image/jpeg');
    expect(replaceRes.body.data.coverImage.alt).toBe('Updated JPEG Cover');

    const firstFilePath = path.join(tempUploads, firstStoredName);
    expect(fs.existsSync(firstFilePath)).toBe(false);
  });

  it('publishes and unpublishes blog post and triggers webhook revalidation', async () => {
    const post = await Post.create({
      title: 'Incident Response Playbook',
      slug: 'incident-response-playbook',
      excerpt: 'Step-by-step playbook for incident containment and remediation.',
      body: '## Phase 1: Detection\nDetect anomalies swiftly.',
      category: 'guides',
      authorName: 'Admin Writer',
      status: 'draft',
    });

    const pubRes = await request(app)
      .post(`/api/v1/admin/blog/${post._id}/publish`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({});
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.status).toBe('published');
    expect(pubRes.body.data.publishedAt).toBeDefined();

    expect(revalidateMock).toHaveBeenCalledWith(
      expect.arrayContaining(['/', '/blog', '/sitemap.xml', '/blog/incident-response-playbook']),
    );

    const unpubRes = await request(app)
      .post(`/api/v1/admin/blog/${post._id}/unpublish`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({});
    expect(unpubRes.status).toBe(200);
    expect(unpubRes.body.data.status).toBe('draft');
  });

  it('deletes a post and cleans up its stored cover image file', async () => {
    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const storedName = `${crypto.randomUUID()}.png`;
    fs.mkdirSync(tempUploads, { recursive: true });
    fs.writeFileSync(path.join(tempUploads, storedName), validPng);

    const post = await Post.create({
      title: 'Post To Delete',
      slug: 'post-to-delete',
      excerpt: 'Will be deleted.',
      body: '## To Delete\nContent.',
      category: 'company-news',
      authorName: 'Admin Writer',
      status: 'draft',
      coverImage: {
        storedName,
        ext: '.png',
        mime: 'image/png',
        sizeBytes: validPng.length,
        sha256: 'abc123',
        alt: 'Cover to delete',
      },
    });

    const delRes = await request(app)
      .delete(`/api/v1/admin/blog/${post._id}`)
      .set('Cookie', authCookie)
      .set('Origin', adminOrigin)
      .set('X-CSRF-Token', csrfToken);

    expect(delRes.status).toBe(200);
    expect(await Post.findById(post._id)).toBeNull();
    expect(fs.existsSync(path.join(tempUploads, storedName))).toBe(false);
  });
});

